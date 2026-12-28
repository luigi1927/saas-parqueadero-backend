import test from 'node:test';
import assert from 'node:assert/strict';
import { dbPool } from '../database/mysql.config.js';
import { MySQLParqueaderoRepository } from './MySQLParqueaderoRepository.js';

interface LlamadaSql {
    sql: string;
    params: unknown[];
}

function crearConexionSimulada(opciones: {
    affectedRowsUpdate?: number;
    fallarOutbox?: boolean;
    alActualizarEstado?: () => number;
} = {}) {
    const llamadas: LlamadaSql[] = [];
    const eventosTx: string[] = [];
    let liberada = false;

    const conexion = {
        beginTransaction: async () => { eventosTx.push('BEGIN'); },
        commit: async () => { eventosTx.push('COMMIT'); },
        rollback: async () => { eventosTx.push('ROLLBACK'); },
        release: () => { liberada = true; eventosTx.push('RELEASE'); },
        execute: async (sql: string, params: unknown[] = []) => {
            llamadas.push({ sql, params });
            if (/UPDATE suscripciones_parqueadero/i.test(sql)) {
                const affectedRows = opciones.alActualizarEstado
                    ? opciones.alActualizarEstado()
                    : (opciones.affectedRowsUpdate ?? 1);
                return [{ affectedRows }, []];
            }
            if (/INSERT INTO notificaciones_outbox/i.test(sql)) {
                eventosTx.push('OUTBOX');
                if (opciones.fallarOutbox) {
                    throw new Error('Fallo al insertar en notificaciones_outbox');
                }
                return [{ affectedRows: 1 }, []];
            }
            return [{ affectedRows: 1 }, []];
        }
    };

    return { conexion, llamadas, eventosTx, estaLiberada: () => liberada };
}

test('confirmarSuscripcion pendiente genera exactamente 1 evento Outbox RENOVACION_SAAS en la misma transacción', async () => {
    const sim = crearConexionSimulada({ affectedRowsUpdate: 1 });
    const original = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => sim.conexion;
    try {
        const repo = new MySQLParqueaderoRepository();
        const resultado = await repo.confirmarSuscripcion(7, 42, 3);
        assert.equal(resultado, 42);

        const outboxCalls = sim.llamadas.filter(l => /INSERT INTO notificaciones_outbox/i.test(l.sql));
        assert.equal(outboxCalls.length, 1);
        assert.equal(outboxCalls[0]?.params[0], 'saas:42');
        assert.equal(outboxCalls[0]?.params[1], 'RENOVACION_SAAS');
        assert.equal(outboxCalls[0]?.params[2], 7);
        assert.deepEqual(JSON.parse(String(outboxCalls[0]?.params[3])), { suscripcionId: 42 });

        const idxBegin = sim.eventosTx.indexOf('BEGIN');
        const idxOutbox = sim.eventosTx.indexOf('OUTBOX');
        const idxCommit = sim.eventosTx.indexOf('COMMIT');
        assert.ok(idxBegin >= 0 && idxBegin < idxOutbox && idxOutbox < idxCommit);
        assert.equal(sim.eventosTx.includes('ROLLBACK'), false);
        assert.equal(sim.estaLiberada(), true);
    } finally {
        dbPool.getConnection = original;
    }
});

test('confirmarSuscripcion ya confirmada o inexistente hace rollback y no genera evento Outbox', async () => {
    const sim = crearConexionSimulada({ affectedRowsUpdate: 0 });
    const original = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => sim.conexion;
    try {
        const repo = new MySQLParqueaderoRepository();
        await assert.rejects(() => repo.confirmarSuscripcion(7, 42, 3), /no existe o ya fue confirmada/i);

        const outboxCalls = sim.llamadas.filter(l => /INSERT INTO notificaciones_outbox/i.test(l.sql));
        assert.equal(outboxCalls.length, 0);
        assert.equal(sim.eventosTx.filter(e => e === 'ROLLBACK').length, 1);
        assert.equal(sim.eventosTx.includes('COMMIT'), false);
        assert.equal(sim.estaLiberada(), true);
    } finally {
        dbPool.getConnection = original;
    }
});

test('confirmarSuscripcion revierte transacción si falla la escritura en Outbox', async () => {
    const sim = crearConexionSimulada({ affectedRowsUpdate: 1, fallarOutbox: true });
    const original = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => sim.conexion;
    try {
        const repo = new MySQLParqueaderoRepository();
        await assert.rejects(() => repo.confirmarSuscripcion(7, 42, 3), /notificaciones_outbox/);

        assert.equal(sim.eventosTx.filter(e => e === 'ROLLBACK').length, 1);
        assert.equal(sim.eventosTx.includes('COMMIT'), false);
        assert.equal(sim.estaLiberada(), true);
    } finally {
        dbPool.getConnection = original;
    }
});

test('confirmarSuscripcion concurrente no duplica evento Outbox', async () => {
    let estadoPendiente = true;
    const eventosOutbox: unknown[] = [];

    const crearConexionConcurrente = () => {
        let txRolledBack = false;
        const conn = {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => { txRolledBack = true; },
            release: () => {},
            execute: async (sql: string, params: unknown[] = []) => {
                if (/UPDATE suscripciones_parqueadero/i.test(sql)) {
                    if (estadoPendiente) {
                        estadoPendiente = false;
                        return [{ affectedRows: 1 }, []];
                    }
                    return [{ affectedRows: 0 }, []];
                }
                if (/INSERT INTO notificaciones_outbox/i.test(sql) && !txRolledBack) {
                    eventosOutbox.push(params[0]);
                    return [{ affectedRows: 1 }, []];
                }
                return [{ affectedRows: 1 }, []];
            }
        };
        return conn;
    };

    const original = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => crearConexionConcurrente();
    try {
        const repo = new MySQLParqueaderoRepository();
        const resultados = await Promise.allSettled([
            repo.confirmarSuscripcion(7, 42, 3),
            repo.confirmarSuscripcion(7, 42, 3)
        ]);
        const exitos = resultados.filter(r => r.status === 'fulfilled');
        const rechazos = resultados.filter(r => r.status === 'rejected');

        assert.equal(exitos.length, 1);
        assert.equal(rechazos.length, 1);
        assert.deepEqual(eventosOutbox, ['saas:42']);
    } finally {
        dbPool.getConnection = original;
    }
});

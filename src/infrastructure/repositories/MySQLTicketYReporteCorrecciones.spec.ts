import test from 'node:test';
import assert from 'node:assert/strict';
import { dbPool } from '../database/mysql.config.js';
import { MySQLTicketRepository } from './MySQLTicketRepository.js';
import { MySQLReporteRepository } from './MySQLReporteRepository.js';

interface LlamadaSql {
    sql: string;
    params: unknown[];
}

function crearConexionTicketSimulada(opciones: {
    parqueaderoExiste?: boolean;
    placaYaActiva?: boolean;
    vehiculosActivos?: number;
    limiteMotos?: number;
    estadoParqueadero?: string;
    estadoPago?: string;
    fechaVencimiento?: string;
    insertId?: number;
} = {}) {
    const llamadas: LlamadaSql[] = [];
    const eventos: string[] = [];
    let liberada = false;

    const conexion = {
        beginTransaction: async () => { eventos.push('BEGIN'); },
        commit: async () => { eventos.push('COMMIT'); },
        rollback: async () => { eventos.push('ROLLBACK'); },
        release: () => { liberada = true; eventos.push('RELEASE'); },
        execute: async (sql: string, params: unknown[] = []) => {
            llamadas.push({ sql, params });
            if (/SELECT\s+id,\s*estado\s+FROM\s+parqueaderos\s+WHERE\s+id\s*=\s*\?\s+FOR\s+UPDATE/i.test(sql)) {
                eventos.push('FOR_UPDATE');
                if (opciones.parqueaderoExiste === false) {
                    return [[], []];
                }
                return [[{ id: params[0], estado: opciones.estadoParqueadero ?? 'ACTIVO' }], []];
            }
            if (/SELECT\s+id\s+FROM\s+tickets\s+WHERE\s+parqueadero_id\s*=\s*\?\s+AND\s+placa\s*=\s*\?\s+AND\s+estado\s*=\s*'ACTIVO'/i.test(sql)) {
                eventos.push('CHECK_PLACA');
                return [opciones.placaYaActiva ? [{ id: 99 }] : [], []];
            }
            if (/FROM\s+suscripciones_parqueadero/i.test(sql)) {
                eventos.push('CHECK_CAPACIDAD');
                return [[{
                    estado_parqueadero: opciones.estadoParqueadero ?? 'ACTIVO',
                    limite_motos: opciones.limiteMotos ?? 2,
                    vehiculos_activos: opciones.vehiculosActivos ?? 1,
                    estado_pago: opciones.estadoPago ?? 'APROBADO',
                    fecha_vencimiento: opciones.fechaVencimiento ?? '2099-12-31'
                }], []];
            }
            if (/INSERT\s+INTO\s+tickets/i.test(sql)) {
                eventos.push('INSERT');
                return [{ insertId: opciones.insertId ?? 123, affectedRows: 1 }, []];
            }
            return [[], []];
        }
    };

    return { conexion, llamadas, eventos, estaLiberada: () => liberada };
}

// ============================================================================
// H-01 · Control atómico de capacidad con FOR UPDATE en MySQLTicketRepository
// ============================================================================

test('H-01: crearTicket ejecuta BEGIN -> FOR UPDATE -> validación de placa y capacidad -> INSERT -> COMMIT', async () => {
    const sim = crearConexionTicketSimulada({ vehiculosActivos: 1, limiteMotos: 2, insertId: 55 });
    const originalGetConnection = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => sim.conexion;
    try {
        const repo = new MySQLTicketRepository();
        const ticketId = await repo.crearTicket({
            parqueaderoId: 10,
            codigoQr: 'qr-h01-ok',
            placa: 'ABC123',
            tipoVehiculo: 'OCASIONAL',
            turnoIngresoId: 7
        });

        assert.equal(ticketId, 55);
        assert.deepEqual(sim.eventos, ['BEGIN', 'FOR_UPDATE', 'CHECK_PLACA', 'CHECK_CAPACIDAD', 'INSERT', 'COMMIT', 'RELEASE']);
        assert.equal(sim.estaLiberada(), true);
    } finally {
        dbPool.getConnection = originalGetConnection;
    }
});

test('H-01: crearTicket hace ROLLBACK y no inserta cuando se alcanza el límite de capacidad', async () => {
    const sim = crearConexionTicketSimulada({ vehiculosActivos: 2, limiteMotos: 2 });
    const originalGetConnection = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => sim.conexion;
    try {
        const repo = new MySQLTicketRepository();
        await assert.rejects(
            () => repo.crearTicket({
                parqueaderoId: 10,
                codigoQr: 'qr-h01-full',
                placa: 'DEF456',
                tipoVehiculo: 'OCASIONAL',
                turnoIngresoId: 7
            }),
            /límite de vehículos activos/i
        );

        assert.deepEqual(sim.eventos, ['BEGIN', 'FOR_UPDATE', 'CHECK_PLACA', 'CHECK_CAPACIDAD', 'ROLLBACK', 'RELEASE']);
        assert.equal(sim.llamadas.some((l) => /INSERT\s+INTO\s+tickets/i.test(l.sql)), false);
        assert.equal(sim.estaLiberada(), true);
    } finally {
        dbPool.getConnection = originalGetConnection;
    }
});

test('H-01: crearTicket concurrente serializado por FOR UPDATE permite solo 1 ingreso cuando limite_motos = 2 y activos = 1', async () => {
    let activos = 1;
    const limiteMotos = 2;
    let inserts = 0;
    let lockPromise: Promise<void> = Promise.resolve();

    const crearConexionConcurrente = () => {
        let liberarLock: (() => void) | null = null;
        return {
            beginTransaction: async () => {},
            commit: async () => {
                if (liberarLock) {
                    liberarLock();
                    liberarLock = null;
                }
            },
            rollback: async () => {
                if (liberarLock) {
                    liberarLock();
                    liberarLock = null;
                }
            },
            release: () => {
                if (liberarLock) {
                    liberarLock();
                    liberarLock = null;
                }
            },
            execute: async (sql: string, params: unknown[] = []) => {
                if (/FOR\s+UPDATE/i.test(sql)) {
                    const anterior = lockPromise;
                    lockPromise = new Promise<void>((resolve) => {
                        liberarLock = resolve;
                    });
                    await anterior;
                    return [[{ id: params[0], estado: 'ACTIVO' }], []];
                }
                if (/SELECT\s+id\s+FROM\s+tickets/i.test(sql)) {
                    return [[], []];
                }
                if (/FROM\s+suscripciones_parqueadero/i.test(sql)) {
                    return [[{
                        estado_parqueadero: 'ACTIVO',
                        limite_motos: limiteMotos,
                        vehiculos_activos: activos,
                        estado_pago: 'APROBADO',
                        fecha_vencimiento: '2099-12-31'
                    }], []];
                }
                if (/INSERT\s+INTO\s+tickets/i.test(sql)) {
                    activos += 1;
                    inserts += 1;
                    return [{ insertId: 100 + inserts, affectedRows: 1 }, []];
                }
                return [[], []];
            }
        };
    };

    const originalGetConnection = dbPool.getConnection;
    (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => crearConexionConcurrente();
    try {
        const repo = new MySQLTicketRepository();
        const resultados = await Promise.allSettled([
            repo.crearTicket({ parqueaderoId: 10, codigoQr: 'qr-c1', placa: 'CON001', tipoVehiculo: 'OCASIONAL', turnoIngresoId: 7 }),
            repo.crearTicket({ parqueaderoId: 10, codigoQr: 'qr-c2', placa: 'CON002', tipoVehiculo: 'OCASIONAL', turnoIngresoId: 7 })
        ]);

        assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 1);
        assert.equal(resultados.filter((r) => r.status === 'rejected').length, 1);
        assert.equal(inserts, 1);
        assert.equal(activos, 2);
    } finally {
        dbPool.getConnection = originalGetConnection;
    }
});

// ============================================================================
// H-02 · Placeholders y parámetros en obtenerActividadOperarios
// ============================================================================

test('H-02: obtenerActividadOperarios alinea exactamente los placeholders ? con params y filtra por parqueaderoId', async () => {
    const llamadas: LlamadaSql[] = [];
    const originalExecute = dbPool.execute;
    (dbPool as unknown as { execute: (sql: string, params?: unknown[]) => Promise<unknown> }).execute = async (sql: string, params: unknown[] = []) => {
        llamadas.push({ sql, params });
        if (/FROM\s+usuarios\s+usuario/i.test(sql)) {
            return [[{
                operarioId: 5,
                operarioNombre: 'Operario Demo',
                ingresosRegistrados: 3,
                salidasRegistradas: 2,
                anulaciones: 0,
                recaudo: 15000
            }], []];
        }
        return [[{ tipo_accion: 'APERTURA_TURNO', cantidad: 1 }], []];
    };

    try {
        const repo = new MySQLReporteRepository();
        const reporte = await repo.obtenerActividadOperarios(42, {
            fechaInicio: '2026-12-01',
            fechaFin: '2026-12-28'
        });

        assert.equal(llamadas.length, 2);
        for (const llamada of llamadas) {
            const placeholders = (llamada.sql.match(/\?/g) ?? []).length;
            assert.equal(
                placeholders,
                llamada.params.length,
                `El número de placeholders (${placeholders}) debe coincidir con params.length (${llamada.params.length})`
            );
        }

        const consultaPrincipal = llamadas[0]!;
        const filtrosParqueaderoTicket = (consultaPrincipal.sql.match(/ticket\.parqueadero_id\s*=\s*\?/gi) ?? []).length;
        assert.equal(filtrosParqueaderoTicket, 4, 'Las 4 subconsultas sobre tickets deben filtrar por ticket.parqueadero_id = ?');
        assert.deepEqual(consultaPrincipal.params, [
            42, '2026-12-01', '2026-12-28',
            42, '2026-12-01', '2026-12-28',
            42, '2026-12-01', '2026-12-28',
            42, '2026-12-01', '2026-12-28',
            42
        ]);
        assert.equal(reporte.operarios.length, 1);
        assert.equal(reporte.operarios[0]?.recaudo, 15000);
    } finally {
        dbPool.execute = originalExecute;
    }
});

// ============================================================================
// H-03 · Efectivo esperado en obtenerCuadreCaja (solo EFECTIVO)
// ============================================================================

test('H-03: obtenerCuadreCaja filtra metodo_pago = EFECTIVO en tickets y pagos_mensualidades y calcula esperado = base + efectivo - egresos', async () => {
    const llamadas: LlamadaSql[] = [];
    const originalExecute = dbPool.execute;
    (dbPool as unknown as { execute: (sql: string, params?: unknown[]) => Promise<unknown> }).execute = async (sql: string, params: unknown[] = []) => {
        llamadas.push({ sql, params });
        return [[{
            turnoId: 11,
            cajero: 'Cajero T12',
            fechaApertura: '2026-12-28 08:00',
            fechaCierre: '2026-12-28 16:00',
            montoInicial: 100,
            estadoTurno: 'CERRADO',
            declarado: 130,
            ingresosOcasionales: 50,
            ingresosMensualidades: 0,
            egresos: 20
        }], []];
    };

    try {
        const repo = new MySQLReporteRepository();
        const cuadre = await repo.obtenerCuadreCaja(42, {
            fechaInicio: '2026-12-28',
            fechaFin: '2026-12-28'
        });

        assert.equal(llamadas.length, 1);
        const sql = llamadas[0]!.sql;
        assert.match(sql, /ticket\.metodo_pago\s*=\s*'EFECTIVO'/i, 'La subconsulta de tickets debe filtrar metodo_pago = EFECTIVO');
        assert.match(sql, /pago\.metodo_pago\s*=\s*'EFECTIVO'/i, 'La subconsulta de pagos_mensualidades debe filtrar metodo_pago = EFECTIVO');

        assert.equal(cuadre.totalIngresos, 50);
        assert.equal(cuadre.totalEgresos, 20);
        assert.equal(cuadre.totalEsperado, 130);
        assert.equal(cuadre.turnos[0]?.esperado, 130);
        assert.equal(cuadre.turnos[0]?.diferencia, 0);
    } finally {
        dbPool.execute = originalExecute;
    }
});

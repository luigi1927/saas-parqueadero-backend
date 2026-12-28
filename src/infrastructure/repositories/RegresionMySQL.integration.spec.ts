import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { dbPool } from '../database/mysql.config.js';
import { MySQLDisponibilidadRepository } from './MySQLDisponibilidadRepository.js';
import { MySQLTicketRepository } from './MySQLTicketRepository.js';
import { MySQLTurnoRepository } from './MySQLTurnoRepository.js';
import { MySQLEgresoRepository } from './MySQLEgresoRepository.js';
import { MySQLClienteMensualRepository } from './MySQLClienteMensualRepository.js';
import { MySQLTarifaRepository } from './MySQLTarifaRepository.js';
import { MySQLParqueaderoRepository } from './MySQLParqueaderoRepository.js';
import { MySQLPlanSaasRepository } from './MySQLPlanSaasRepository.js';
import { MySQLUsuarioRepository } from './MySQLUsuarioRepository.js';
import { MySQLCalendarioHabilRepository } from './MySQLCalendarioHabilRepository.js';
import { MySQLConfiguracionMensualidadRepository } from './MySQLConfiguracionMensualidadRepository.js';
import { MySQLConfiguracionCobrosDigitalesRepository } from './MySQLConfiguracionCobrosDigitalesRepository.js';
import { MySQLNotificacionesInternasRepository } from './MySQLNotificacionesInternasRepository.js';
import { MySQLReporteRepository } from './MySQLReporteRepository.js';
import { PasarelaCobroReferenciaService } from '../services/PasarelaCobroReferenciaService.js';
import { ConsultarDisponibilidadUseCase } from '../../application/use-cases/ConsultarDisponibilidadUseCase.js';
import { RegistrarEntradaUseCase } from '../../application/use-cases/RegistrarEntradaUseCase.js';
import { AbrirTurnoUseCase } from '../../application/use-cases/AbrirTurnoUseCase.js';
import { ConsultarEstadoTurnoUseCase } from '../../application/use-cases/ConsultarEstadoTurnoUseCase.js';
import { CerrarTurnoUseCase } from '../../application/use-cases/CerrarTurnoUseCase.js';
import { RegistrarEgresoUseCase } from '../../application/use-cases/RegistrarEgresoUseCase.js';
import { RegistrarClienteMensualUseCase } from '../../application/use-cases/RegistrarClienteMensualUseCase.js';
import { RegistrarPagoMensualidadUseCase } from '../../application/use-cases/RegistrarPagoMensualidadUseCase.js';
import { GestionarClienteMensualUseCase } from '../../application/use-cases/GestionarClienteMensualUseCase.js';
import { ConsultarEstadoMensualidadQrUseCase } from '../../application/use-cases/ConsultarEstadoMensualidadQrUseCase.js';
import { GestionarMovimientoMensualQrUseCase } from '../../application/use-cases/GestionarMovimientoMensualQrUseCase.js';
import { RegistrarParqueaderoUseCase } from '../../application/use-cases/RegistrarParqueaderoUseCase.js';
import { GestionarMiPerfilUseCase } from '../../application/use-cases/GestionarMiPerfilUseCase.js';
import { GestionarOperarioUseCase } from '../../application/use-cases/GestionarOperarioUseCase.js';
import { GestionarCalendarioHabilUseCase } from '../../application/use-cases/GestionarCalendarioHabilUseCase.js';
import { GestionarConfiguracionMensualidadUseCase } from '../../application/use-cases/GestionarConfiguracionMensualidadUseCase.js';
import { CrearCobroDigitalMensualidadUseCase } from '../../application/use-cases/CrearCobroDigitalMensualidadUseCase.js';
import type { RegistrarSalidaUseCase } from '../../application/use-cases/RegistrarSalidaUseCase.js';
import type { IWhatsAppService } from '../../domain/services/IWhatsAppService.js';

let secuencia = 0;

function tokenCorto(prefijo: string, maxLen: number): string {
    secuencia += 1;
    const base = `${prefijo}${Date.now().toString(36).slice(-5)}${secuencia}${Math.floor(Math.random() * 36).toString(36)}`;
    return base.slice(0, maxLen).toUpperCase();
}

function fechaBogotaHoy(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}

function sumarDiasFecha(fechaYmd: string, dias: number): string {
    const [y, m, d] = fechaYmd.split('-').map(Number);
    const dt = new Date(Date.UTC(y!, m! - 1, d! + dias));
    return dt.toISOString().slice(0, 10);
}

const whatsappNoop = {
    estaConectado: () => false,
    enviarBienvenidaMensualidad: async () => true,
    enviarMenuPrincipal: async () => true
} as unknown as IWhatsAppService;

interface SeedParqueadero {
    parqueaderoId: number;
    planId: number;
    adminId: number;
    suscripcionId: number;
    tarifaId: number;
    tag: string;
}

async function obtenerRolId(nombre: string): Promise<number> {
    const [rows] = await dbPool.execute<RowDataPacket[]>('SELECT id FROM roles WHERE nombre = ? LIMIT 1', [nombre]);
    const id = rows[0]?.id;
    assert.ok(typeof id === 'number', `Debe existir el rol ${nombre} en la base de pruebas.`);
    return id;
}

async function crearPlanPrueba(limiteMotos: number, precioMensual = 80000): Promise<number> {
    const nombre = `Plan REG ${tokenCorto('P', 12)}`;
    const [res] = await dbPool.execute<ResultSetHeader>(`
        INSERT INTO planes_saas
            (nombre, gema, precio_mensual, limite_motos, soporta_whatsapp, soporta_pagos_digitales,
             soporta_ver_reportes, soporta_descargar_reportes, recordatorios_whatsapp)
        VALUES (?, 'DIAMANTE', ?, ?, 1, 1, 1, 1, 1)
    `, [nombre, precioMensual, limiteMotos]);
    return res.insertId;
}

async function crearParqueaderoAislado(opciones: {
    limiteMotos?: number;
    estadoParqueadero?: 'PRUEBA_GRATUITA' | 'ACTIVO' | 'VENCIDO' | 'SUSPENDIDO';
    estadoPago?: 'APROBADO' | 'PENDIENTE' | 'RECHAZADO';
    precioMensualidad?: number;
    precioPlan?: number;
    diasVencimiento?: number;
    planIdExistente?: number;
} = {}): Promise<SeedParqueadero> {
    const tag = tokenCorto('R', 8);
    const planId = opciones.planIdExistente ?? await crearPlanPrueba(opciones.limiteMotos ?? 2, opciones.precioPlan ?? 80000);
    const rolAdminId = await obtenerRolId('ADMIN_PARQUEADERO');
    const hoy = fechaBogotaHoy();
    const vencimiento = sumarDiasFecha(hoy, opciones.diasVencimiento ?? 30);

    const [pRes] = await dbPool.execute<ResultSetHeader>(`
        INSERT INTO parqueaderos (nombre_comercial, nit_documento, ciudad, direccion, telefono_contacto, fecha_fin_prueba, estado)
        VALUES (?, ?, 'Bogotá', 'Calle Prueba 123', '3001234567', ?, ?)
    `, [`Parking REG ${tag}`, tokenCorto('NIT', 18), vencimiento, opciones.estadoParqueadero ?? 'ACTIVO']);
    const parqueaderoId = pRes.insertId;

    await dbPool.execute('INSERT INTO branding_parqueaderos (parqueadero_id) VALUES (?)', [parqueaderoId]);
    await dbPool.execute('INSERT INTO configuracion_mensualidades (parqueadero_id) VALUES (?)', [parqueaderoId]);

    const [tRes] = await dbPool.execute<ResultSetHeader>(`
        INSERT INTO tarifas (parqueadero_id, nombre, precio_base_hora, minutos_gracia, hora_inicio_nocturna,
                             hora_fin_nocturna, tipo_recargo_nocturno, valor_recargo_nocturno, precio_mensualidad, activo)
        VALUES (?, 'Tarifa REG', 2000.00, 5, '22:00:00', '06:00:00', 'VALOR_FIJO', 3000.00, ?, 1)
    `, [parqueaderoId, opciones.precioMensualidad ?? 50000]);

    const [uRes] = await dbPool.execute<ResultSetHeader>(`
        INSERT INTO usuarios (parqueadero_id, rol_id, nombre, documento_id, telefono, email, pin_hash, estado)
        VALUES (?, ?, ?, ?, '3001112233', ?, 'hash-reg', 'ACTIVO')
    `, [parqueaderoId, rolAdminId, `Admin ${tag}`, tokenCorto('DOC', 18), `${tag.toLowerCase()}@reg.test`]);

    const [sRes] = await dbPool.execute<ResultSetHeader>(`
        INSERT INTO suscripciones_parqueadero
            (parqueadero_id, plan_id, fecha_inicio, fecha_vencimiento, monto_pagado, metodo_pago, transaccion_id, estado_pago)
        VALUES (?, ?, ?, ?, ?, 'TRANSFERENCIA', ?, ?)
    `, [parqueaderoId, planId, hoy, vencimiento, opciones.precioPlan ?? 80000, `TX-${tag}-${randomUUID().slice(0, 8)}`, opciones.estadoPago ?? 'APROBADO']);

    return {
        parqueaderoId,
        planId,
        adminId: uRes.insertId,
        suscripcionId: sRes.insertId,
        tarifaId: tRes.insertId,
        tag
    };
}

async function limpiarDatosSemilla(parqueaderoIds: number[], planIds: number[]): Promise<void> {
    for (const parqueaderoId of parqueaderoIds) {
        await dbPool.execute('DELETE FROM notificaciones_internas WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM notificaciones_outbox WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM notificaciones_mensualidades WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM intenciones_pago_mensualidades WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM auditoria_eventos WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute(
            'DELETE FROM egresos_caja_menor WHERE turno_caja_id IN (SELECT id FROM turnos_caja WHERE parqueadero_id = ?)',
            [parqueaderoId]
        );
        await dbPool.execute('DELETE FROM pagos_mensualidades WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM tickets WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM clientes_mensuales WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM turnos_caja WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM suscripciones_parqueadero WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM tarifas WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM branding_parqueaderos WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM configuracion_mensualidades WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM configuracion_notificaciones_internas WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM configuracion_cobros_digitales WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM dias_no_habiles_parqueadero WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('UPDATE usuarios SET creado_por = NULL WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM usuarios WHERE parqueadero_id = ?', [parqueaderoId]);
        await dbPool.execute('DELETE FROM parqueaderos WHERE id = ?', [parqueaderoId]);
    }
    for (const planId of planIds) {
        await dbPool.execute('DELETE FROM planes_saas WHERE id = ?', [planId]);
    }
    for (const parqueaderoId of parqueaderoIds) {
        for (const tabla of [
            'parqueaderos',
            'suscripciones_parqueadero',
            'notificaciones_outbox',
            'tickets',
            'turnos_caja',
            'clientes_mensuales',
            'usuarios'
        ] as const) {
            const columna = tabla === 'parqueaderos' ? 'id' : 'parqueadero_id';
            const [rows] = await dbPool.execute<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM ${tabla} WHERE ${columna} = ?`, [parqueaderoId]);
            assert.equal(Number(rows[0]?.total ?? 0), 0, `No deben quedar registros huérfanos en ${tabla} para parqueadero ${parqueaderoId}`);
        }
    }
    for (const planId of planIds) {
        const [rows] = await dbPool.execute<RowDataPacket[]>('SELECT COUNT(*) AS total FROM planes_saas WHERE id = ?', [planId]);
        assert.equal(Number(rows[0]?.total ?? 0), 0, `No debe quedar plan huérfano ${planId}`);
    }
}

test.after(async () => {
    await dbPool.end();
});

// ============================================================================
// T03 · QR y vigencia en día calendario de Bogotá contra MySQL real
// ============================================================================

test('T03 MySQL: QR renovado persiste y consulta/ingreso respetan día calendario de Bogotá', async () => {
    const seed = await crearParqueaderoAislado({ limiteMotos: 5 });
    try {
        const clienteRepo = new MySQLClienteMensualRepository();
        const ticketRepo = new MySQLTicketRepository();
        const turnoRepo = new MySQLTurnoRepository();
        const tarifaRepo = new MySQLTarifaRepository();

        const turnoId = await turnoRepo.abrirTurno({
            parqueaderoId: seed.parqueaderoId,
            usuarioId: seed.adminId,
            montoInicialEfectivo: 100
        });

        const codigoQr = `qr-t03-${randomUUID()}`;
        const [cRes] = await dbPool.execute<ResultSetHeader>(`
            INSERT INTO clientes_mensuales
                (parqueadero_id, usuario_id, placa, codigo_qr, nombre_propietario, tratamiento, telefono_whatsapp,
                 dia_pago_mensual, fecha_inicio, fecha_vencimiento, estado)
            VALUES (?, ?, ?, ?, 'Cliente T03', 'NEUTRO', '3001234567', 30, '2026-11-30', '2026-12-30', 'AL_DIA')
        `, [seed.parqueaderoId, seed.adminId, tokenCorto('Q', 7), codigoQr]);

        // Renovación de QR al cambiar teléfono
        const qrNuevo = await new GestionarClienteMensualUseCase(clienteRepo, ticketRepo)
            .cambiarTelefono(cRes.insertId, seed.parqueaderoId, seed.adminId, '3009876543');
        assert.ok(qrNuevo.codigoQr && qrNuevo.codigoQr !== codigoQr);
        assert.equal(await clienteRepo.buscarPorCodigoQr(codigoQr), null);

        const registrarEntrada = new RegistrarEntradaUseCase(ticketRepo, clienteRepo, whatsappNoop);
        const registrarSalida = {} as unknown as RegistrarSalidaUseCase;

        // 2026-12-31T04:59:59Z = 2026-12-30 23:59:59 Bogotá -> vigente
        const antesMedianoche = new Date('2026-12-31T04:59:59Z');
        const estadoVigente = await new ConsultarEstadoMensualidadQrUseCase(clienteRepo, ticketRepo, () => antesMedianoche)
            .ejecutar(qrNuevo.codigoQr!);
        assert.equal(estadoVigente.mensualidadVigente, true);

        // 2026-12-31T05:00:00Z = 2026-12-31 00:00:00 Bogotá -> vencida
        const enMedianoche = new Date('2026-12-31T05:00:00Z');
        const estadoVencido = await new ConsultarEstadoMensualidadQrUseCase(clienteRepo, ticketRepo, () => enMedianoche)
            .ejecutar(qrNuevo.codigoQr!);
        assert.equal(estadoVencido.mensualidadVigente, false);

        await assert.rejects(
            () => new GestionarMovimientoMensualQrUseCase(clienteRepo, ticketRepo, registrarEntrada, registrarSalida, () => enMedianoche)
                .entrada(qrNuevo.codigoQr!, seed.parqueaderoId, seed.adminId),
            /VENCIDA/i
        );

        // Al renovar antes de medianoche de Bogotá el ingreso sí se registra
        const ingreso = await new GestionarMovimientoMensualQrUseCase(clienteRepo, ticketRepo, registrarEntrada, registrarSalida, () => antesMedianoche)
            .entrada(qrNuevo.codigoQr!, seed.parqueaderoId, seed.adminId);
        assert.equal(ingreso.vehiculo, 'DENTRO');
        assert.ok(ingreso.ticketId > 0);
        assert.ok(turnoId > 0 && (await tarifaRepo.buscarActivaPorParqueadero(seed.parqueaderoId)) !== null);
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId], [seed.planId]);
    }
});

// ============================================================================
// T04 · Outbox transaccional, rollback y concurrencia contra MySQL real
// ============================================================================

test('T04 MySQL: confirmarSuscripcion genera 1 evento Outbox, revierte si falla y no duplica en concurrencia', async () => {
    const seed = await crearParqueaderoAislado({ estadoParqueadero: 'PRUEBA_GRATUITA', estadoPago: 'PENDIENTE' });
    const seedRollback = await crearParqueaderoAislado({ estadoParqueadero: 'PRUEBA_GRATUITA', estadoPago: 'PENDIENTE', planIdExistente: seed.planId });
    try {
        const repo = new MySQLParqueaderoRepository();

        // 1. Rollback real si falla el INSERT en notificaciones_outbox
        const originalGetConnection = dbPool.getConnection.bind(dbPool);
        (dbPool as unknown as { getConnection: () => Promise<unknown> }).getConnection = async () => {
            const conn = await originalGetConnection();
            const originalExecute = conn.execute.bind(conn);
            conn.execute = (async (sql: string, params?: unknown[]) => {
                if (typeof sql === 'string' && /INSERT INTO notificaciones_outbox/i.test(sql)) {
                    throw new Error('Fallo simulado de Outbox en transacción MySQL');
                }
                return params === undefined
                    ? originalExecute(sql)
                    : originalExecute(sql, params as never);
            }) as typeof conn.execute;
            return conn;
        };
        try {
            await assert.rejects(
                () => repo.confirmarSuscripcion(seedRollback.parqueaderoId, seedRollback.suscripcionId, seedRollback.adminId),
                /Fallo simulado de Outbox/
            );
        } finally {
            dbPool.getConnection = originalGetConnection;
        }

        const [susRb] = await dbPool.execute<RowDataPacket[]>('SELECT estado_pago FROM suscripciones_parqueadero WHERE id = ?', [seedRollback.suscripcionId]);
        assert.equal(susRb[0]?.estado_pago, 'PENDIENTE');
        const [outboxRb] = await dbPool.execute<RowDataPacket[]>('SELECT COUNT(*) AS total FROM notificaciones_outbox WHERE clave_evento = ?', [`saas:${seedRollback.suscripcionId}`]);
        assert.equal(Number(outboxRb[0]?.total ?? 0), 0);

        // 2. Confirmación concurrente real sobre el mismo pendiente
        const resultados = await Promise.allSettled([
            repo.confirmarSuscripcion(seed.parqueaderoId, seed.suscripcionId, seed.adminId),
            repo.confirmarSuscripcion(seed.parqueaderoId, seed.suscripcionId, seed.adminId)
        ]);
        assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 1);
        assert.equal(resultados.filter((r) => r.status === 'rejected').length, 1);

        const [susOk] = await dbPool.execute<RowDataPacket[]>('SELECT estado_pago FROM suscripciones_parqueadero WHERE id = ?', [seed.suscripcionId]);
        assert.equal(susOk[0]?.estado_pago, 'APROBADO');
        const [parqOk] = await dbPool.execute<RowDataPacket[]>('SELECT estado FROM parqueaderos WHERE id = ?', [seed.parqueaderoId]);
        assert.equal(parqOk[0]?.estado, 'ACTIVO');

        const [outboxOk] = await dbPool.execute<RowDataPacket[]>(
            'SELECT clave_evento, tipo, parqueadero_id FROM notificaciones_outbox WHERE clave_evento = ?',
            [`saas:${seed.suscripcionId}`]
        );
        assert.equal(outboxOk.length, 1);
        assert.equal(outboxOk[0]?.tipo, 'RENOVACION_SAAS');
        assert.equal(Number(outboxOk[0]?.parqueadero_id), seed.parqueaderoId);
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId, seedRollback.parqueaderoId], [seed.planId]);
    }
});

// ============================================================================
// T07 · Disponibilidad y concurrencia real contra MySQL (capacidad 2)
// ============================================================================

test('T07 MySQL: capacidad 2 con 0, 1 y 2 activos; dos ingresos concurrentes no deben superar capacidad 2', async () => {
    const seed = await crearParqueaderoAislado({ limiteMotos: 2 });
    try {
        const dispUc = new ConsultarDisponibilidadUseCase(new MySQLDisponibilidadRepository(), fechaBogotaHoy);
        const ticketRepo = new MySQLTicketRepository();
        const turnoRepo = new MySQLTurnoRepository();
        const clienteRepo = new MySQLClienteMensualRepository();
        const entradaUc = new RegistrarEntradaUseCase(ticketRepo, clienteRepo, whatsappNoop);

        await turnoRepo.abrirTurno({
            parqueaderoId: seed.parqueaderoId,
            usuarioId: seed.adminId,
            montoInicialEfectivo: 100
        });

        assert.deepEqual(await dispUc.ejecutar(seed.parqueaderoId), { capacidad: 2, activos: 0, disponibles: 2 });

        await entradaUc.ejecutar({ parqueaderoId: seed.parqueaderoId, usuarioIngresoId: seed.adminId, placa: tokenCorto('A', 7) });
        assert.deepEqual(await dispUc.ejecutar(seed.parqueaderoId), { capacidad: 2, activos: 1, disponibles: 1 });

        // Dos ingresos concurrentes con 1 activo y límite 2: como máximo 1 debe prosperar.
        const concurrentes = await Promise.allSettled([
            entradaUc.ejecutar({ parqueaderoId: seed.parqueaderoId, usuarioIngresoId: seed.adminId, placa: tokenCorto('B', 7) }),
            entradaUc.ejecutar({ parqueaderoId: seed.parqueaderoId, usuarioIngresoId: seed.adminId, placa: tokenCorto('C', 7) })
        ]);
        const [conteoRows] = await dbPool.execute<RowDataPacket[]>(
            "SELECT COUNT(*) AS activos FROM tickets WHERE parqueadero_id = ? AND estado = 'ACTIVO'",
            [seed.parqueaderoId]
        );
        const activosTrasConcurrencia = Number(conteoRows[0]?.activos ?? 0);
        assert.equal(
            activosTrasConcurrencia,
            2,
            `Defecto de concurrencia T07: se permitieron ${activosTrasConcurrencia} vehículos activos con límite 2 (exitos=${concurrentes.filter((r) => r.status === 'fulfilled').length}).`
        );
        assert.deepEqual(await dispUc.ejecutar(seed.parqueaderoId), { capacidad: 2, activos: 2, disponibles: 0 });
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId], [seed.planId]);
    }
});

// ============================================================================
// T08 + T09 · Turnos, caja y egresos contra MySQL real
// ============================================================================

test('T08 + T09 MySQL: base 100, efectivo 50 (+ otro método), egreso 20 -> 130; cierre persistido y rechazo en turno cerrado', async () => {
    const seed = await crearParqueaderoAislado({ limiteMotos: 5 });
    try {
        const turnoRepo = new MySQLTurnoRepository();
        const egresoRepo = new MySQLEgresoRepository();
        const clienteRepo = new MySQLClienteMensualRepository();

        const apertura = await new AbrirTurnoUseCase(turnoRepo).ejecutar({
            parqueaderoId: seed.parqueaderoId,
            usuarioId: seed.adminId,
            montoInicialEfectivo: 100
        });

        await dbPool.execute(`
            INSERT INTO tickets (parqueadero_id, codigo_qr, placa, tipo_vehiculo, fecha_entrada, fecha_salida, total_pagado, metodo_pago, estado, turno_ingreso_id, turno_salida_id)
            VALUES
                (?, ?, ?, 'OCASIONAL', NOW(), NOW(), 50.00, 'EFECTIVO', 'FINALIZADO', ?, ?),
                (?, ?, ?, 'OCASIONAL', NOW(), NOW(), 80.00, 'NEQUI', 'FINALIZADO', ?, ?)
        `, [
            seed.parqueaderoId, randomUUID(), tokenCorto('E', 7), apertura.turnoId, apertura.turnoId,
            seed.parqueaderoId, randomUUID(), tokenCorto('N', 7), apertura.turnoId, apertura.turnoId
        ]);

        const egreso = await new RegistrarEgresoUseCase(egresoRepo, turnoRepo).ejecutar({
            parqueaderoId: seed.parqueaderoId,
            usuarioId: seed.adminId,
            monto: 20,
            motivo: 'Insumos de aseo REG'
        });
        assert.equal(egreso.monto, 20);

        const estado = await new ConsultarEstadoTurnoUseCase(turnoRepo, clienteRepo).ejecutar(seed.adminId, seed.parqueaderoId);
        assert.equal(estado.turno?.efectivoEsperadoEnCaja, 130);
        assert.equal(estado.turno?.ventasOtrosMetodosActuales, 80);

        const cierre = await new CerrarTurnoUseCase(turnoRepo, clienteRepo).ejecutar({
            turnoId: apertura.turnoId,
            parqueaderoId: seed.parqueaderoId,
            usuarioId: seed.adminId,
            efectivoReportadoCierre: 130
        });
        assert.equal(cierre.efectivoCalculadoSistema, 130);
        assert.equal(cierre.diferenciaCierre, 0);

        const [turnoDb] = await dbPool.execute<RowDataPacket[]>('SELECT estado, monto_efectivo_esperado, monto_efectivo_declarado, total_egresos_caja FROM turnos_caja WHERE id = ?', [apertura.turnoId]);
        assert.equal(turnoDb[0]?.estado, 'CERRADO');
        assert.equal(Number(turnoDb[0]?.monto_efectivo_esperado), 130);
        assert.equal(Number(turnoDb[0]?.monto_efectivo_declarado), 130);
        assert.equal(Number(turnoDb[0]?.total_egresos_caja), 20);

        await assert.rejects(
            () => new RegistrarEgresoUseCase(egresoRepo, turnoRepo).ejecutar({
                parqueaderoId: seed.parqueaderoId,
                usuarioId: seed.adminId,
                monto: 10,
                motivo: 'Intento con turno cerrado'
            }),
            /turno de caja abierto/i
        );
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId], [seed.planId]);
    }
});

// ============================================================================
// T10 · Mensualidades en MySQL real
// ============================================================================

test('T10 MySQL: alta mensual, pago con turno, cancelación y reactivación', async () => {
    const seed = await crearParqueaderoAislado({ limiteMotos: 5, precioMensualidad: 50000 });
    try {
        const clienteRepo = new MySQLClienteMensualRepository();
        const turnoRepo = new MySQLTurnoRepository();
        const tarifaRepo = new MySQLTarifaRepository();
        const ticketRepo = new MySQLTicketRepository();

        await turnoRepo.abrirTurno({ parqueaderoId: seed.parqueaderoId, usuarioId: seed.adminId, montoInicialEfectivo: 100 });
        const placa = tokenCorto('M', 7);

        const cliente = await new RegistrarClienteMensualUseCase(clienteRepo, turnoRepo, tarifaRepo, whatsappNoop).ejecutar(seed.adminId, {
            parqueaderoId: seed.parqueaderoId,
            placa,
            nombreCliente: 'Cliente Mensual REG',
            tratamiento: 'SR',
            telefono: '3005556677',
            fechaInicioContrato: fechaBogotaHoy(),
            diaPagoMensual: 15,
            metodoPagoInicial: 'EFECTIVO'
        });
        assert.equal(cliente.placa, placa);

        await assert.rejects(
            () => new RegistrarClienteMensualUseCase(clienteRepo, turnoRepo, tarifaRepo, whatsappNoop).ejecutar(seed.adminId, {
                parqueaderoId: seed.parqueaderoId,
                placa,
                nombreCliente: 'Duplicado',
                tratamiento: 'SR',
                telefono: '3005556677',
                metodoPagoInicial: 'EFECTIVO'
            }),
            /ya existe un cliente mensual/i
        );

        const pago = await new RegistrarPagoMensualidadUseCase(clienteRepo, turnoRepo, tarifaRepo).ejecutar(seed.adminId, {
            clienteMensualId: cliente.id,
            parqueaderoId: seed.parqueaderoId,
            monto: 0,
            metodoPago: 'EFECTIVO',
            canal: 'FISICO',
            idempotencyKey: `t10-${randomUUID()}`
        });
        assert.equal(pago.monto, 50000);

        const gestionar = new GestionarClienteMensualUseCase(clienteRepo, ticketRepo);
        const cancelada = await gestionar.cancelar(cliente.id, seed.parqueaderoId, seed.adminId, 'Retiro temporal REG');
        assert.equal(cancelada.estado, 'CANCELADA');

        const reactivada = await gestionar.reactivar(cliente.id, seed.parqueaderoId, seed.adminId, 'Regreso REG');
        assert.notEqual(reactivada.estado, 'CANCELADA');
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId], [seed.planId]);
    }
});

// ============================================================================
// T11 · Planes y parqueaderos SaaS en MySQL real
// ============================================================================

test('T11 MySQL: alta con plan límite 2, renovación pendiente/aprobada y confirmación repetida', async () => {
    const planId = await crearPlanPrueba(2, 90000);
    const parqueaderoIds: number[] = [];
    try {
        const parqueaderoRepo = new MySQLParqueaderoRepository();
        const usuarioRepo = new MySQLUsuarioRepository();
        const useCase = new RegistrarParqueaderoUseCase(parqueaderoRepo, usuarioRepo);

        const alta = await useCase.ejecutar({
            nombreComercial: `Parking T11 ${tokenCorto('T', 6)}`,
            nitDocumento: tokenCorto('NT11', 18),
            ciudad: 'Bogotá',
            direccion: 'Cra 10 # 20-30',
            telefonoContacto: '3001234567',
            planId,
            nombreAdministrador: 'Admin T11',
            documentoAdministrador: tokenCorto('DT11', 18),
            telefonoAdministrador: '3007654321',
            pinAdministrador: '1234'
        });
        parqueaderoIds.push(alta.parqueaderoId);

        const detalleInicial = await useCase.detalle(alta.parqueaderoId);
        assert.equal(detalleInicial?.estado, 'PRUEBA_GRATUITA');
        assert.equal(detalleInicial?.suscripcion?.estadoPago, 'PENDIENTE');

        await useCase.confirmarSuscripcion(alta.parqueaderoId, alta.suscripcionId, alta.administradorId);
        await assert.rejects(
            () => useCase.confirmarSuscripcion(alta.parqueaderoId, alta.suscripcionId, alta.administradorId),
            /ya fue confirmada/i
        );

        const detalleConfirmado = await useCase.detalle(alta.parqueaderoId);
        assert.equal(detalleConfirmado?.estado, 'ACTIVO');
        assert.equal(detalleConfirmado?.suscripcion?.estadoPago, 'APROBADO');

        const [outbox] = await dbPool.execute<RowDataPacket[]>(
            'SELECT COUNT(*) AS total FROM notificaciones_outbox WHERE clave_evento = ?',
            [`saas:${alta.suscripcionId}`]
        );
        assert.equal(Number(outbox[0]?.total ?? 0), 1);

        // Renovación aprobada idempotente por transaccion_id
        const tx = `TX-T11-${randomUUID()}`;
        const renovacion1 = await useCase.renovarSuscripcion(alta.parqueaderoId, alta.administradorId, {
            planId,
            metodoPago: 'NEQUI',
            transaccionId: tx
        });
        const renovacion2 = await useCase.renovarSuscripcion(alta.parqueaderoId, alta.administradorId, {
            planId,
            metodoPago: 'NEQUI',
            transaccionId: tx
        });
        assert.equal(renovacion1, renovacion2);
    } finally {
        await limpiarDatosSemilla(parqueaderoIds, [planId]);
    }
});

// ============================================================================
// T12 + T13 · Reportes operativos y reportes SaaS en MySQL real
// ============================================================================

test('T12 + T13 MySQL: reportes operativos y SaaS contrastados contra datos semilla', async () => {
    const planId = await crearPlanPrueba(5, 100000);
    const seedAprobado = await crearParqueaderoAislado({ planIdExistente: planId, estadoParqueadero: 'ACTIVO', estadoPago: 'APROBADO', precioPlan: 100000 });
    const seedPendiente = await crearParqueaderoAislado({ planIdExistente: planId, estadoParqueadero: 'PRUEBA_GRATUITA', estadoPago: 'PENDIENTE', precioPlan: 100000 });
    try {
        const hoy = fechaBogotaHoy();
        const rango = { fechaInicio: hoy, fechaFin: hoy };
        const repo = new MySQLReporteRepository();
        const turnoRepo = new MySQLTurnoRepository();

        const turnoId = await turnoRepo.abrirTurno({
            parqueaderoId: seedAprobado.parqueaderoId,
            usuarioId: seedAprobado.adminId,
            montoInicialEfectivo: 100
        });
        await dbPool.execute(`
            INSERT INTO tickets (parqueadero_id, codigo_qr, placa, tipo_vehiculo, fecha_entrada, fecha_salida, total_pagado, metodo_pago, estado, turno_ingreso_id, turno_salida_id)
            VALUES
                (?, ?, ?, 'OCASIONAL', NOW(), NOW(), 50.00, 'EFECTIVO', 'FINALIZADO', ?, ?),
                (?, ?, ?, 'OCASIONAL', NOW(), NOW(), 80.00, 'NEQUI', 'FINALIZADO', ?, ?)
        `, [
            seedAprobado.parqueaderoId, randomUUID(), tokenCorto('R1', 7), turnoId, turnoId,
            seedAprobado.parqueaderoId, randomUUID(), tokenCorto('R2', 7), turnoId, turnoId
        ]);
        await new MySQLEgresoRepository().registrar({
            turnoCajaId: turnoId,
            usuarioId: seedAprobado.adminId,
            monto: 20,
            motivo: 'Egreso reporte REG'
        });

        const recaudo = await repo.obtenerRecaudo(seedAprobado.parqueaderoId, rango);
        assert.equal(recaudo.totalOcasional, 130);
        assert.equal(recaudo.totalRecaudado, 130);

        const egresos = await repo.obtenerEgresos(seedAprobado.parqueaderoId, rango);
        assert.equal(egresos.totalEgresos, 20);
        assert.equal(egresos.cantidadEgresos, 1);

        const ocupacion = await repo.obtenerOcupacion(seedAprobado.parqueaderoId, rango);
        assert.equal(ocupacion.totalEntradas, 2);
        assert.equal(ocupacion.totalSalidas, 2);

        const cuadre = await repo.obtenerCuadreCaja(seedAprobado.parqueaderoId, rango);
        assert.equal(cuadre.totalIngresos, 50);
        assert.equal(cuadre.totalEgresos, 20);
        assert.equal(cuadre.turnos[0]?.esperado, 130);

        const mora = await repo.obtenerMora(seedAprobado.parqueaderoId, { pagina: 1, limite: 20 });
        assert.equal(mora.alDia + mora.porVencer + mora.vencido, 0);

        const recaudoMens = await repo.obtenerRecaudoMensualidades(seedAprobado.parqueaderoId, rango);
        assert.equal(recaudoMens.totalPagado, 0);

        const desercion = await repo.obtenerDesercion(seedAprobado.parqueaderoId, rango);
        assert.equal(desercion.canceladasEnPeriodo, 0);

        const anulaciones = await repo.obtenerAnulaciones(seedAprobado.parqueaderoId, rango);
        assert.equal(anulaciones.totalAnulados, 0);

        // T13 · Reportes SaaS con 2 parqueaderos (APROBADO y PENDIENTE)
        const rentabilidad = await repo.obtenerRentabilidad(rango);
        const itemAprobado = rentabilidad.parqueaderos.find((p) => p.parqueaderoId === seedAprobado.parqueaderoId);
        const itemPendiente = rentabilidad.parqueaderos.find((p) => p.parqueaderoId === seedPendiente.parqueaderoId);
        assert.equal(itemAprobado?.recaudoOcasional, 130);
        assert.equal(itemAprobado?.costoPlanMensual, 100000);
        assert.equal(itemPendiente?.planActual, null);

        const suscripciones = await repo.obtenerSuscripciones(rango);
        assert.ok(suscripciones.vigentes >= 1);
        assert.ok(suscripciones.sinSuscripcion >= 1);

        const uso = await repo.obtenerUsoPlataforma(rango);
        assert.equal(uso.parqueaderos.find((p) => p.parqueaderoId === seedAprobado.parqueaderoId)?.ticketsPeriodo, 2);
        assert.equal(uso.parqueaderos.find((p) => p.parqueaderoId === seedPendiente.parqueaderoId)?.ticketsPeriodo, 0);

        // Actividad de operarios: placeholders y filtros por parqueadero alineados (H-02)
        const actividad = await repo.obtenerActividadOperarios(seedAprobado.parqueaderoId, rango);
        assert.ok(Array.isArray(actividad.operarios));
    } finally {
        await limpiarDatosSemilla([seedAprobado.parqueaderoId, seedPendiente.parqueaderoId], [planId]);
    }
});

// ============================================================================
// T14 + T15 + T16 + T17 · Perfil, operarios, calendario y configuración
// ============================================================================

test('T14 + T15 + T16 + T17 MySQL: persistencia de perfil, operarios, calendario e independencia de configuraciones', async () => {
    const seed = await crearParqueaderoAislado({ limiteMotos: 5 });
    try {
        const parqueaderoRepo = new MySQLParqueaderoRepository();
        const usuarioRepo = new MySQLUsuarioRepository();
        const planRepo = new MySQLPlanSaasRepository();
        const turnoRepo = new MySQLTurnoRepository();

        // T14 · Perfil propio + mejora de plan pendiente
        const perfilUc = new GestionarMiPerfilUseCase(parqueaderoRepo, usuarioRepo, planRepo, turnoRepo);
        await perfilUc.actualizarParqueaderoPropio(seed.parqueaderoId, {
            nombreComercial: `Editado ${seed.tag}`,
            ciudad: 'Medellín',
            direccion: 'Av Siempre Viva 742',
            telefonoContacto: '3101234567'
        });
        const detallePerfil = await perfilUc.obtenerParqueaderoPropio(seed.parqueaderoId);
        assert.equal(detallePerfil.nombreComercial, `Editado ${seed.tag}`);
        assert.equal(detallePerfil.ciudad, 'Medellín');

        const upgradeId = await perfilUc.mejorarPlan(seed.parqueaderoId, seed.adminId, {
            planId: seed.planId,
            metodoPago: 'NEQUI',
            transaccionId: `UPG-${randomUUID()}`
        });
        const pagosPerfil = await perfilUc.listarPagos(seed.parqueaderoId);
        assert.equal(pagosPerfil.find((p) => p.id === upgradeId)?.estadoPago, 'PENDIENTE');

        // T15 · Operarios: alta, duplicado, edición y estado
        const opUc = new GestionarOperarioUseCase(usuarioRepo);
        const docOp = tokenCorto('OP', 16);
        const op = await opUc.registrar(seed.parqueaderoId, seed.adminId, {
            nombre: 'Operario REG',
            documentoId: docOp,
            telefono: '3004445566',
            pin: '5678'
        });
        await assert.rejects(
            () => opUc.registrar(seed.parqueaderoId, seed.adminId, {
                nombre: 'Duplicado',
                documentoId: docOp,
                telefono: '3004445566',
                pin: '5678'
            }),
            /ya existe un usuario con ese documento/i
        );
        await opUc.actualizar(seed.parqueaderoId, seed.adminId, op.id!, { nombre: 'Operario Editado', telefono: '3115556677' });
        await opUc.cambiarEstado(seed.parqueaderoId, seed.adminId, op.id!, 'INACTIVO', 'Pausa REG');
        const listaOps = await opUc.listar(seed.parqueaderoId);
        const opPersistido = listaOps.find((u) => u.id === op.id);
        assert.equal(opPersistido?.nombre, 'Operario Editado');
        assert.equal(opPersistido?.estado, 'INACTIVO');

        // T16 · Calendario hábil
        const calUc = new GestionarCalendarioHabilUseCase(new MySQLCalendarioHabilRepository());
        const dia = await calUc.agregar(seed.parqueaderoId, '2026-12-25', 'Navidad REG');
        assert.equal((await calUc.listar(seed.parqueaderoId)).some((d) => d.id === dia.id), true);
        await calUc.eliminar(seed.parqueaderoId, dia.id);
        assert.equal((await calUc.listar(seed.parqueaderoId)).some((d) => d.id === dia.id), false);

        // T17 · Independencia entre configuración WhatsApp e internas
        const cfgWaUc = new GestionarConfiguracionMensualidadUseCase(new MySQLConfiguracionMensualidadRepository());
        const cfgIntRepo = new MySQLNotificacionesInternasRepository();

        await cfgIntRepo.guardarConfiguracion(seed.parqueaderoId, 4);
        await cfgWaUc.actualizar(seed.parqueaderoId, {
            diasGracia: 5,
            diasAvisoPrevio: 1,
            diasAvisoVencido: 2,
            horaEnvioWhatsapp: '10:30:00',
            horasPlazoPagoPresencial: 48,
            whatsappHabilitado: false
        });
        assert.equal(await cfgIntRepo.obtenerConfiguracion(seed.parqueaderoId), 4);
        const cfgWa = await cfgWaUc.obtener(seed.parqueaderoId);
        assert.equal(cfgWa.diasGracia, 5);
        assert.equal(cfgWa.whatsappHabilitado, false);
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId], [seed.planId]);
    }
});

// ============================================================================
// T18 · Cobros digitales contra MySQL real con pasarela simulada
// ============================================================================

test('T18 MySQL: intención digital pendiente y confirmación/reintento sin duplicar pagos', async () => {
    const seed = await crearParqueaderoAislado({ limiteMotos: 5, precioMensualidad: 50000 });
    try {
        const clienteRepo = new MySQLClienteMensualRepository();
        const cfgCobrosRepo = new MySQLConfiguracionCobrosDigitalesRepository();
        const tarifaRepo = new MySQLTarifaRepository();
        const turnoRepo = new MySQLTurnoRepository();
        const pasarela = new PasarelaCobroReferenciaService();

        await cfgCobrosRepo.actualizar(seed.parqueaderoId, {
            nequiNumero: '3001234567',
            nequiAlias: '@REG',
            activo: true
        });
        const cliente = await clienteRepo.crearCliente({
            parqueaderoId: seed.parqueaderoId,
            placa: tokenCorto('D', 7),
            nombreCliente: 'Cliente Digital REG',
            tratamiento: 'NEUTRO',
            telefono: '3001234567',
            fechaInicioContrato: fechaBogotaHoy(),
            diaPagoMensual: 15,
            metodoPagoInicial: 'NEQUI'
        });

        const cobro = await new CrearCobroDigitalMensualidadUseCase(clienteRepo, cfgCobrosRepo, tarifaRepo, pasarela)
            .ejecutar(seed.parqueaderoId, cliente.id, 'NEQUI');
        assert.equal(cobro.monto, 50000);

        const [intencionInicial] = await dbPool.execute<RowDataPacket[]>(
            'SELECT estado, referencia_externa FROM intenciones_pago_mensualidades WHERE id = ?',
            [cobro.intencionId]
        );
        assert.equal(intencionInicial[0]?.estado, 'PENDIENTE_PAGO_DIGITAL');

        const pagarUc = new RegistrarPagoMensualidadUseCase(clienteRepo, turnoRepo, tarifaRepo);
        const idemKey = `t18-idem-${randomUUID()}`;
        const pago1 = await pagarUc.ejecutar(seed.adminId, {
            clienteMensualId: cliente.id,
            parqueaderoId: seed.parqueaderoId,
            monto: 50000,
            metodoPago: 'NEQUI',
            canal: 'DIGITAL',
            referenciaExterna: cobro.referenciaExterna,
            idempotencyKey: idemKey
        });
        const pago2 = await pagarUc.ejecutar(seed.adminId, {
            clienteMensualId: cliente.id,
            parqueaderoId: seed.parqueaderoId,
            monto: 50000,
            metodoPago: 'NEQUI',
            canal: 'DIGITAL',
            referenciaExterna: cobro.referenciaExterna,
            idempotencyKey: idemKey
        });
        assert.equal(pago1.id, pago2.id);

        const [pagosCount] = await dbPool.execute<RowDataPacket[]>(
            'SELECT COUNT(*) AS total FROM pagos_mensualidades WHERE cliente_id = ? AND parqueadero_id = ?',
            [cliente.id, seed.parqueaderoId]
        );
        assert.equal(Number(pagosCount[0]?.total ?? 0), 1);

        const [intencionFinal] = await dbPool.execute<RowDataPacket[]>(
            'SELECT estado, pago_mensualidad_id FROM intenciones_pago_mensualidades WHERE id = ?',
            [cobro.intencionId]
        );
        assert.equal(intencionFinal[0]?.estado, 'PAGADA');
        assert.equal(Number(intencionFinal[0]?.pago_mensualidad_id), pago1.id);
    } finally {
        await limpiarDatosSemilla([seed.parqueaderoId], [seed.planId]);
    }
});

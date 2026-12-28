import assert from 'node:assert/strict';
import test from 'node:test';
import { ConsultarDisponibilidadUseCase } from './ConsultarDisponibilidadUseCase.js';
import { RegistrarEntradaUseCase } from './RegistrarEntradaUseCase.js';
import { AbrirTurnoUseCase } from './AbrirTurnoUseCase.js';
import { ConsultarEstadoTurnoUseCase } from './ConsultarEstadoTurnoUseCase.js';
import { CerrarTurnoUseCase } from './CerrarTurnoUseCase.js';
import { ActualizarBaseTurnoUseCase } from './ActualizarBaseTurnoUseCase.js';
import { RegistrarEgresoUseCase } from './RegistrarEgresoUseCase.js';
import { RegistrarClienteMensualUseCase } from './RegistrarClienteMensualUseCase.js';
import { RegistrarPagoMensualidadUseCase } from './RegistrarPagoMensualidadUseCase.js';
import { GestionarClienteMensualUseCase } from './GestionarClienteMensualUseCase.js';
import { GestionarPlanSaasUseCase } from './GestionarPlanSaasUseCase.js';
import { RegistrarParqueaderoUseCase } from './RegistrarParqueaderoUseCase.js';
import { ActualizarEstadosSaasUseCase } from './ActualizarEstadosSaasUseCase.js';
import { ConsultarReporteOperativoUseCase } from './ConsultarReporteOperativoUseCase.js';
import { ConsultarReporteRecaudoUseCase } from './ConsultarReporteRecaudoUseCase.js';
import { ConsultarReportesSaasUseCase } from './ConsultarReportesSaasUseCase.js';
import { GestionarMiPerfilUseCase } from './GestionarMiPerfilUseCase.js';
import { GestionarOperarioUseCase } from './GestionarOperarioUseCase.js';
import { GestionarCalendarioHabilUseCase } from './GestionarCalendarioHabilUseCase.js';
import { GestionarConfiguracionMensualidadUseCase } from './GestionarConfiguracionMensualidadUseCase.js';
import { GestionarConfiguracionCobrosUseCase } from './GestionarConfiguracionCobrosUseCase.js';
import { CrearCobroDigitalMensualidadUseCase } from './CrearCobroDigitalMensualidadUseCase.js';
import { EnviarNotificacionesMensualidadUseCase } from './EnviarNotificacionesMensualidadUseCase.js';
import { ReintentarNotificacionMensualidadUseCase } from './ReintentarNotificacionMensualidadUseCase.js';
import { PasarelaCobroReferenciaService } from '../../infrastructure/services/PasarelaCobroReferenciaService.js';
import { calcularPrimerPeriodoMensualidad, calcularPeriodoRenovado } from '../../domain/services/CalcularPeriodoMensualidad.js';
import type { IDisponibilidadRepository } from '../../domain/repositories/IDisponibilidadRepository.js';
import type { ITicketRepository } from '../../domain/repositories/ITicketRepository.js';
import type { IClienteMensualRepository } from '../../domain/repositories/IClienteMensualRepository.js';
import type { ITurnoRepository } from '../../domain/repositories/ITurnoRepository.js';
import type { IEgresoRepository } from '../../domain/repositories/IEgresoRepository.js';
import type { ITarifaRepository } from '../../domain/repositories/ITarifaRepository.js';
import type { IPlanSaasRepository } from '../../domain/repositories/IPlanSaasRepository.js';
import type { IParqueaderoRepository } from '../../domain/repositories/IParqueaderoRepository.js';
import type { IUsuario, IUsuarioRepository } from '../../domain/repositories/IUsuarioRepository.js';
import type { IReporteRepository } from '../../domain/repositories/IReporteRepository.js';
import type { ICalendarioHabilRepository, IDiaNoHabil } from '../../domain/repositories/ICalendarioHabilRepository.js';
import type { IConfiguracionMensualidadRepository } from '../../domain/repositories/IConfiguracionMensualidadRepository.js';
import type { IConfiguracionCobrosDigitalesRepository } from '../../domain/repositories/IConfiguracionCobrosDigitalesRepository.js';
import type { INotificacionesInternasRepository } from '../../domain/repositories/INotificacionesInternasRepository.js';
import type { INotificacionMensualidadRepository } from '../../domain/repositories/INotificacionMensualidadRepository.js';
import type { IWhatsAppService } from '../../domain/services/IWhatsAppService.js';
import type { IClienteMensual, INotificacionMensualidadPendiente, IPagoMensualidad } from '../../domain/types/clienteMensual.types.js';
import type { ITurnoCaja } from '../../domain/types/turno.types.js';
import type { ITarifa } from '../../domain/types/tarifa.types.js';
import type { IPlanSaas } from '../../domain/types/planSaas.types.js';
import type { IConfiguracionMensualidad } from '../../domain/types/configuracionMensualidad.types.js';
import type { IConfiguracionCobrosDigitales } from '../../domain/types/configuracionCobros.types.js';

const fechaBase = new Date('2026-12-27T12:00:00Z');

function crearTarifa(overrides: Partial<ITarifa> = {}): ITarifa {
    return {
        id: 1,
        parqueaderoId: 10,
        nombre: 'Tarifa Motos',
        precioBaseHora: 2000,
        minutosGracia: 5,
        horaInicioNocturna: '22:00:00',
        horaFinNocturna: '06:00:00',
        tipoRecargoNocturno: 'VALOR_FIJO',
        valorRecargoNocturno: 3000,
        precioMensualidad: 50000,
        activo: true,
        ...overrides
    };
}

function crearTurno(overrides: Partial<ITurnoCaja> = {}): ITurnoCaja {
    return {
        id: 1,
        parqueaderoId: 10,
        usuarioId: 5,
        fechaApertura: fechaBase,
        montoInicialEfectivo: 100,
        efectivoCalculadoSistema: 0,
        diferenciaCierre: 0,
        totalEgresosCaja: 20,
        estado: 'ABIERTO',
        ...overrides
    };
}

function crearClienteMensual(overrides: Partial<IClienteMensual> = {}): IClienteMensual {
    return {
        id: 1,
        parqueaderoId: 10,
        placa: 'ABC123',
        codigoQr: 'qr-abc-123',
        nombreCliente: 'Ana Pérez',
        tratamiento: 'SRA',
        telefono: '3001234567',
        fechaInicioContrato: new Date('2026-11-30T00:00:00Z'),
        fechaVencimiento: new Date('2026-12-30T00:00:00Z'),
        diaPagoMensual: 30,
        activo: true,
        estado: 'AL_DIA',
        ...overrides
    };
}

function crearPlan(overrides: Partial<IPlanSaas> = {}): IPlanSaas {
    return {
        id: 1,
        nombre: 'Plan Límite 2',
        gema: 'BRONCE',
        precioMensual: 80000,
        limiteMotos: 2,
        soportaWhatsapp: true,
        soportaPagosDigitales: false,
        soportaVerReportes: false,
        soportaDescargarReportes: false,
        recordatoriosWhatsapp: false,
        ...overrides
    };
}

// ============================================================================
// T07 · Disponibilidad y control de capacidad en entrada
// ============================================================================

test('T07: disponibilidad con capacidad 2 y 0, 1 y 2 vehículos activos', async () => {
    for (const [activos, esperado] of [[0, 2], [1, 1], [2, 0]] as const) {
        const repo: IDisponibilidadRepository = {
            obtener: async () => ({
                capacidad: 2,
                activos,
                estadoParqueadero: 'ACTIVO',
                estadoPago: 'APROBADO',
                fechaVencimiento: '2026-12-31'
            })
        };
        const useCase = new ConsultarDisponibilidadUseCase(repo, () => '2026-12-27');
        assert.deepEqual(await useCase.ejecutar(10), { capacidad: 2, activos, disponibles: esperado });
    }
});

test('T07: RegistrarEntradaUseCase rechaza ingreso cuando la capacidad está llena', async () => {
    let ticketsCreados = 0;
    const ticketRepo = {
        buscarTurnoAbierto: async () => 1,
        buscarTicketActivoPorPlaca: async () => null,
        puedeRegistrarEntrada: async () => false,
        obtenerTarifaVigente: async () => 1,
        crearTicket: async () => {
            ticketsCreados += 1;
            return 99;
        },
        obtenerNombreParqueadero: async () => 'Parqueadero Demo'
    } as unknown as ITicketRepository;
    const clienteRepo = {
        tieneAccesoMensual: async () => false
    } as unknown as IClienteMensualRepository;

    const useCase = new RegistrarEntradaUseCase(ticketRepo, clienteRepo);
    await assert.rejects(
        () => useCase.ejecutar({ parqueaderoId: 10, usuarioIngresoId: 5, placa: 'ZZZ999' }),
        /límite de vehículos activos/i
    );
    assert.equal(ticketsCreados, 0);
});

// ============================================================================
// T08 · Turnos y caja
// ============================================================================

test('T08: base 100, efectivo 50, egresos 20 producen 130 y otros métodos no aumentan efectivo', async () => {
    const turno = crearTurno({ montoInicialEfectivo: 100, totalEgresosCaja: 20 });
    let cierreGuardado: { efectivoCalculado: number; efectivoReportado: number; diferencia: number } | null = null;

    const turnoRepo = {
        buscarTurnoAbiertoPorUsuario: async () => turno,
        buscarPorId: async () => turno,
        calcularVentasEfectivoTurno: async () => ({
            totalEfectivoRecaudado: 50,
            totalOtrosMetodos: 999,
            totalTicketsCobrados: 2
        }),
        cerrarTurno: async (datos: { efectivoCalculado: number; efectivoReportado: number; diferencia: number }) => {
            cierreGuardado = datos;
        }
    } as unknown as ITurnoRepository;
    const clienteRepo = {
        calcularRecaudoMensualidadesTurno: async () => ({ totalEfectivo: 0, totalOtros: 50000 })
    } as unknown as IClienteMensualRepository;

    const consulta = new ConsultarEstadoTurnoUseCase(turnoRepo, clienteRepo);
    const estado = await consulta.ejecutar(5, 10);
    assert.equal(estado.tieneTurnoAbierto, true);
    assert.equal(estado.turno?.efectivoEsperadoEnCaja, 130);
    assert.equal(estado.turno?.ventasOtrosMetodosActuales, 50999);

    const cierre = new CerrarTurnoUseCase(turnoRepo, clienteRepo);
    const resultado = await cierre.ejecutar({
        turnoId: 1,
        parqueaderoId: 10,
        usuarioId: 5,
        efectivoReportadoCierre: 130
    });
    assert.equal(resultado.efectivoCalculadoSistema, 130);
    assert.equal(resultado.diferenciaCierre, 0);
    assert.equal(resultado.estadoDiferencia, 'CUADRADO');
    assert.equal(resultado.estado, 'CERRADO');
    assert.deepEqual(cierreGuardado, {
        turnoId: 1,
        efectivoReportado: 130,
        efectivoCalculado: 130,
        diferencia: 0,
        observaciones: undefined
    });
});

test('T08: rechaza montos negativos en apertura, base y cierre, y rechaza cerrar turno ya cerrado', async () => {
    const turnoCerrado = crearTurno({ estado: 'CERRADO' });
    const turnoRepo = {
        buscarTurnoAbiertoPorUsuario: async () => null,
        buscarPorId: async () => turnoCerrado,
        abrirTurno: async () => 1,
        actualizarBaseInicial: async () => {}
    } as unknown as ITurnoRepository;
    const clienteRepo = {} as unknown as IClienteMensualRepository;

    await assert.rejects(
        () => new AbrirTurnoUseCase(turnoRepo).ejecutar({ parqueaderoId: 10, usuarioId: 5, montoInicialEfectivo: -1 }),
        /negativo/i
    );
    await assert.rejects(
        () => new ActualizarBaseTurnoUseCase(turnoRepo).ejecutar(10, -50),
        /no es válida/i
    );
    await assert.rejects(
        () => new CerrarTurnoUseCase(turnoRepo, clienteRepo).ejecutar({
            turnoId: 1,
            parqueaderoId: 10,
            usuarioId: 5,
            efectivoReportadoCierre: -10
        }),
        /negativo/i
    );
    await assert.rejects(
        () => new CerrarTurnoUseCase(turnoRepo, clienteRepo).ejecutar({
            turnoId: 1,
            parqueaderoId: 10,
            usuarioId: 5,
            efectivoReportadoCierre: 100
        }),
        /ya se encuentra cerrado/i
    );
});

// ============================================================================
// T09 · Egresos
// ============================================================================

test('T09: rechaza egreso cero/negativo, motivo vacío/corto y turno cerrado; registra 20 en turno abierto', async () => {
    let turnoAbierto: ITurnoCaja | null = crearTurno();
    const registrados: Array<{ turnoCajaId: number; usuarioId: number; monto: number; motivo: string }> = [];

    const egresoRepo = {
        registrar: async (datos: { turnoCajaId: number; usuarioId: number; monto: number; motivo: string }) => {
            registrados.push(datos);
            return { id: 10, ...datos, fechaRegistro: fechaBase };
        }
    } as unknown as IEgresoRepository;
    const turnoRepo = {
        buscarTurnoAbiertoPorUsuario: async () => turnoAbierto
    } as unknown as ITurnoRepository;

    const useCase = new RegistrarEgresoUseCase(egresoRepo, turnoRepo);

    await assert.rejects(() => useCase.ejecutar({ parqueaderoId: 10, usuarioId: 5, monto: 0, motivo: 'Compra de escoba' }), /mayor a cero/i);
    await assert.rejects(() => useCase.ejecutar({ parqueaderoId: 10, usuarioId: 5, monto: -20, motivo: 'Compra de escoba' }), /mayor a cero/i);
    await assert.rejects(() => useCase.ejecutar({ parqueaderoId: 10, usuarioId: 5, monto: 20, motivo: '   ' }), /motivo/i);
    await assert.rejects(() => useCase.ejecutar({ parqueaderoId: 10, usuarioId: 5, monto: 20, motivo: 'abc' }), /motivo/i);

    turnoAbierto = null;
    await assert.rejects(() => useCase.ejecutar({ parqueaderoId: 10, usuarioId: 5, monto: 20, motivo: 'Compra de café' }), /turno de caja abierto/i);

    turnoAbierto = crearTurno({ id: 7 });
    const egreso = await useCase.ejecutar({ parqueaderoId: 10, usuarioId: 5, monto: 20, motivo: '  Compra de café  ' });
    assert.equal(egreso.monto, 20);
    assert.equal(egreso.motivo, 'Compra de café');
    assert.equal(egreso.turnoCajaId, 7);
    assert.equal(registrados.length, 1);
});

// ============================================================================
// T10 · Mensualidades
// ============================================================================

test('T10: alta con placa duplicada y ausencia de tarifa se rechazan; pago de 50.000 usa turno abierto', async () => {
    const whatsappNoop = {
        enviarBienvenidaMensualidad: async () => true
    } as unknown as IWhatsAppService;

    // Placa duplicada
    const clienteDuplicadoRepo = {
        buscarPorPlaca: async () => crearClienteMensual({ placa: 'ABC123' })
    } as unknown as IClienteMensualRepository;
    const turnoOkRepo = { buscarTurnoAbiertoPorUsuario: async () => crearTurno({ id: 3 }) } as unknown as ITurnoRepository;
    const tarifaOkRepo = { buscarActivaPorParqueadero: async () => crearTarifa({ precioMensualidad: 50000 }) } as unknown as ITarifaRepository;

    await assert.rejects(
        () => new RegistrarClienteMensualUseCase(clienteDuplicadoRepo, turnoOkRepo, tarifaOkRepo, whatsappNoop).ejecutar(5, {
            parqueaderoId: 10,
            placa: 'abc123',
            nombreCliente: 'Juan',
            tratamiento: 'SR',
            telefono: '3001112233',
            metodoPagoInicial: 'EFECTIVO'
        }),
        /ya existe un cliente mensual/i
    );

    // Ausencia de tarifa en alta
    const clienteVacioRepo = {
        buscarPorPlaca: async () => null
    } as unknown as IClienteMensualRepository;
    const tarifaAusenteRepo = { buscarActivaPorParqueadero: async () => null } as unknown as ITarifaRepository;

    await assert.rejects(
        () => new RegistrarClienteMensualUseCase(clienteVacioRepo, turnoOkRepo, tarifaAusenteRepo, whatsappNoop).ejecutar(5, {
            parqueaderoId: 10,
            placa: 'DEF456',
            nombreCliente: 'Juan',
            tratamiento: 'SR',
            telefono: '3001112233',
            metodoPagoInicial: 'EFECTIVO'
        }),
        /no existe una tarifa mensual activa/i
    );

    // Pago de 50.000 con turno abierto
    let pagoRegistrado: { monto: number; turnoCajaId?: number | undefined } | null = null;
    const clientePagoRepo = {
        buscarPorId: async () => crearClienteMensual({ id: 11 }),
        renovarConPago: async (datos: { monto: number; turnoCajaId?: number | undefined }): Promise<IPagoMensualidad> => {
            pagoRegistrado = { monto: datos.monto, turnoCajaId: datos.turnoCajaId };
            return {
                id: 99,
                clienteMensualId: 11,
                parqueaderoId: 10,
                turnoCajaId: datos.turnoCajaId,
                monto: datos.monto,
                metodoPago: 'EFECTIVO',
                periodoPagadoInicio: new Date('2026-12-30'),
                periodoPagadoFin: new Date('2027-01-30')
            };
        }
    } as unknown as IClienteMensualRepository;

    const pagoUseCase = new RegistrarPagoMensualidadUseCase(clientePagoRepo, turnoOkRepo, tarifaOkRepo);
    const pago = await pagoUseCase.ejecutar(5, {
        clienteMensualId: 11,
        parqueaderoId: 10,
        monto: 1, // debe ser sobrescrito por la tarifa activa (50000)
        metodoPago: 'EFECTIVO',
        canal: 'FISICO',
        idempotencyKey: 'idem-t10-1'
    });
    assert.equal(pago.monto, 50000);
    assert.equal(pago.turnoCajaId, 3);
    assert.deepEqual(pagoRegistrado, { monto: 50000, turnoCajaId: 3 });

    // Ausencia de tarifa en renovación
    await assert.rejects(
        () => new RegistrarPagoMensualidadUseCase(clientePagoRepo, turnoOkRepo, tarifaAusenteRepo).ejecutar(5, {
            clienteMensualId: 11,
            parqueaderoId: 10,
            monto: 50000,
            metodoPago: 'EFECTIVO',
            canal: 'FISICO',
            idempotencyKey: 'idem-t10-2'
        }),
        /no existe una tarifa mensual activa/i
    );
});

test('T10: cancelación, reactivación, bloqueo de cambio de placa con ticket activo y ajuste de fin de mes', async () => {
    const estados: string[] = [];
    const cliente = crearClienteMensual({
        id: 12,
        placa: 'OLD123',
        fechaVencimiento: new Date(Date.now() + 15 * 86_400_000)
    });
    const clienteRepo = {
        buscarPorId: async () => cliente,
        buscarPorPlaca: async () => null,
        cambiarEstado: async (_id: number, _p: number, estado: string) => {
            estados.push(estado);
            return { ...cliente, estado: estado as IClienteMensual['estado'] };
        },
        cambiarPlaca: async (_id: number, _p: number, _u: number, placaNueva: string) => ({ ...cliente, placa: placaNueva })
    } as unknown as IClienteMensualRepository;
    const ticketActivoRepo = {
        buscarTicketActivoPorPlaca: async () => ({ id: 55, placa: 'OLD123', estado: 'ACTIVO' })
    } as unknown as ITicketRepository;

    const gestionar = new GestionarClienteMensualUseCase(clienteRepo, ticketActivoRepo);

    await assert.rejects(() => gestionar.cancelar(12, 10, 5, '   '), /motivo/i);
    const cancelada = await gestionar.cancelar(12, 10, 5, 'Solicitó retiro');
    assert.equal(cancelada.estado, 'CANCELADA');

    const reactivada = await gestionar.reactivar(12, 10, 5, 'Regresa al parqueadero');
    assert.equal(reactivada.estado, 'AL_DIA');
    assert.deepEqual(estados, ['CANCELADA', 'AL_DIA']);

    await assert.rejects(
        () => gestionar.cambiarPlaca(12, 10, 5, 'NEW456'),
        /ticket activo/i
    );

    // Fin de mes: 30 de enero -> 28 de febrero (año no bisiesto 2026) / 29 (bisiesto 2028)
    const primero2026 = calcularPrimerPeriodoMensualidad(new Date(2026, 0, 30), 30);
    assert.equal(primero2026.fechaVencimiento.getFullYear(), 2026);
    assert.equal(primero2026.fechaVencimiento.getMonth(), 1);
    assert.equal(primero2026.fechaVencimiento.getDate(), 28);

    const renovado2028 = calcularPeriodoRenovado(new Date(2028, 0, 30), new Date(2028, 0, 29), 30);
    assert.equal(renovado2028.fechaVencimiento.getFullYear(), 2028);
    assert.equal(renovado2028.fechaVencimiento.getMonth(), 1);
    assert.equal(renovado2028.fechaVencimiento.getDate(), 29);
});

// ============================================================================
// T11 · Planes y parqueaderos SaaS
// ============================================================================

test('T11: alta de parqueadero con plan límite 2, renovación aprobada/pendiente y confirmación repetida', async () => {
    const planRepo = {
        crear: async (datos: Parameters<IPlanSaasRepository['crear']>[0], gema: Parameters<IPlanSaasRepository['crear']>[1]) =>
            crearPlan({ ...datos, gema })
    } as unknown as IPlanSaasRepository;
    const planUseCase = new GestionarPlanSaasUseCase(planRepo);
    const plan = await planUseCase.crear({
        nombre: 'Plan Límite 2',
        precioMensual: 80000,
        limiteMotos: 2,
        soportaWhatsapp: true,
        soportaPagosDigitales: false,
        soportaVerReportes: false,
        soportaDescargarReportes: false,
        recordatoriosWhatsapp: false
    });
    assert.equal(plan.limiteMotos, 2);
    assert.equal(plan.gema, 'BRONCE');

    await assert.rejects(() => planUseCase.crear({
        nombre: 'Inválido',
        precioMensual: 10000,
        limiteMotos: 0,
        soportaWhatsapp: false,
        soportaPagosDigitales: false,
        soportaVerReportes: false,
        soportaDescargarReportes: false,
        recordatoriosWhatsapp: false
    }), /límite de motos/i);

    let estadoPago: 'PENDIENTE' | 'APROBADO' = 'PENDIENTE';
    let estadoParqueadero: 'PRUEBA_GRATUITA' | 'ACTIVO' = 'PRUEBA_GRATUITA';
    let avisosEmitidos = 0;
    let estadosActualizados = 0;

    const parqueaderoRepo = {
        registrarConConfiguracion: async () => ({ parqueaderoId: 77, administradorId: 88, suscripcionId: 99 }),
        renovarSuscripcion: async (_p: number, _u: number, _d: unknown, estadoInicial: 'APROBADO' | 'PENDIENTE') => {
            estadoPago = estadoInicial;
            if (estadoInicial === 'APROBADO') estadoParqueadero = 'ACTIVO';
            return 99;
        },
        confirmarSuscripcion: async () => {
            if (estadoPago !== 'PENDIENTE') {
                throw new Error('La suscripción no existe o ya fue confirmada.');
            }
            estadoPago = 'APROBADO';
            estadoParqueadero = 'ACTIVO';
            avisosEmitidos += 1;
            return 99;
        },
        actualizarEstadosPorSuscripcion: async () => {
            estadosActualizados += 1;
        }
    } as unknown as IParqueaderoRepository;
    const usuarioRepo = {} as unknown as IUsuarioRepository;

    const parqueaderoUseCase = new RegistrarParqueaderoUseCase(parqueaderoRepo, usuarioRepo);
    const alta = await parqueaderoUseCase.ejecutar({
        nombreComercial: 'Parking Dos',
        nitDocumento: '900123456-7',
        ciudad: 'Bogotá',
        direccion: 'Calle 1 # 2-3',
        telefonoContacto: '3001234567',
        planId: plan.id,
        nombreAdministrador: 'Admin Demo',
        documentoAdministrador: '10101010',
        telefonoAdministrador: '3007654321',
        pinAdministrador: '1234'
    });
    assert.equal(alta.parqueaderoId, 77);
    assert.equal(estadoPago, 'PENDIENTE');
    assert.equal(estadoParqueadero, 'PRUEBA_GRATUITA');

    // Primera confirmación: aprueba y genera 1 aviso
    const confirmada = await parqueaderoUseCase.confirmarSuscripcion(77, 99, 1);
    assert.equal(confirmada, 99);
    assert.equal(estadoPago, 'APROBADO');
    assert.equal(estadoParqueadero, 'ACTIVO');
    assert.equal(avisosEmitidos, 1);

    // Confirmación repetida: rechazada y sin aviso duplicado
    await assert.rejects(() => parqueaderoUseCase.confirmarSuscripcion(77, 99, 1), /ya fue confirmada/i);
    assert.equal(avisosEmitidos, 1);

    await new ActualizarEstadosSaasUseCase(parqueaderoRepo).ejecutar();
    assert.equal(estadosActualizados, 1);
});

// ============================================================================
// T12 · Reportes operativos
// ============================================================================

test('T12: valida rangos y delega cuadre, egresos, ocupación, mora, recaudo, deserción, anulaciones y actividad', async () => {
    const llamadas: string[] = [];
    const repo = {
        obtenerRecaudo: async (_p: number, r: unknown) => { llamadas.push('recaudo'); return { fechaInicio: '2026-12-01', fechaFin: '2026-12-31', totalOcasional: 100, totalMensualidades: 200, totalRecaudado: 300, porMetodo: [], porDia: [], r }; },
        obtenerCuadreCaja: async () => { llamadas.push('cuadreCaja'); return { ok: 'cuadre' }; },
        obtenerEgresos: async () => { llamadas.push('egresos'); return { ok: 'egresos' }; },
        obtenerOcupacion: async () => { llamadas.push('ocupacion'); return { ok: 'ocupacion' }; },
        obtenerMora: async () => { llamadas.push('mora'); return { ok: 'mora' }; },
        obtenerRecaudoMensualidades: async () => { llamadas.push('recaudoMensualidades'); return { ok: 'recaudoMensualidades' }; },
        obtenerDesercion: async () => { llamadas.push('desercion'); return { ok: 'desercion' }; },
        obtenerAnulaciones: async () => { llamadas.push('anulaciones'); return { ok: 'anulaciones' }; },
        obtenerActividadOperarios: async () => { llamadas.push('actividadOperarios'); return { ok: 'actividadOperarios' }; }
    } as unknown as IReporteRepository;

    const operativo = new ConsultarReporteOperativoUseCase(repo);
    const recaudo = new ConsultarReporteRecaudoUseCase(repo);

    // Rangos inválidos
    assert.throws(() => operativo.cuadreCaja(10, '2026-12-31', '2026-12-01'), /rango de fechas no es válido/i);
    assert.throws(() => operativo.egresos(10, 'no-es-fecha', '2026-12-01'), /rango de fechas no es válido/i);
    assert.throws(() => operativo.ocupacion(10, '2025-01-01', '2026-12-31'), /366 días/i);
    await assert.rejects(() => recaudo.ejecutar(10, { fechaInicio: '2026-12-31', fechaFin: '2026-12-01' }), /rango de fechas no es válido/i);
    await assert.rejects(() => recaudo.ejecutar(10, { fechaInicio: '2025-01-01', fechaFin: '2026-12-31' }), /366 días/i);

    // Delegación con rangos válidos
    await operativo.cuadreCaja(10, '2026-12-01', '2026-12-31');
    await operativo.egresos(10, '2026-12-01', '2026-12-31');
    await operativo.ocupacion(10, '2026-12-01', '2026-12-31');
    await operativo.mora(10, { pagina: 1, limite: 20 });
    await operativo.recaudoMensualidades(10, '2026-12-01', '2026-12-31');
    await operativo.desercion(10, '2026-12-01', '2026-12-31');
    await operativo.anulaciones(10, '2026-12-01', '2026-12-31');
    await operativo.actividadOperarios(10, '2026-12-01', '2026-12-31');
    const rec = await recaudo.ejecutar(10, { fechaInicio: '2026-12-01', fechaFin: '2026-12-31' });
    assert.equal(rec.totalRecaudado, 300);

    assert.deepEqual(llamadas, [
        'cuadreCaja',
        'egresos',
        'ocupacion',
        'mora',
        'recaudoMensualidades',
        'desercion',
        'anulaciones',
        'actividadOperarios',
        'recaudo'
    ]);
});

// ============================================================================
// T13 · Reportes SaaS
// ============================================================================

test('T13: reportes SaaS validan rango invertido y delegan rentabilidad, suscripciones y usoPlataforma', async () => {
    const llamadas: string[] = [];
    const repo = {
        obtenerRentabilidad: async () => { llamadas.push('rentabilidad'); return { totalRecaudado: 150000 }; },
        obtenerSuscripciones: async () => { llamadas.push('suscripciones'); return { vigentes: 1, sinSuscripcion: 1 }; },
        obtenerUsoPlataforma: async () => { llamadas.push('usoPlataforma'); return { parqueaderos: [] }; }
    } as unknown as IReporteRepository;

    const saas = new ConsultarReportesSaasUseCase(repo);
    assert.throws(() => saas.rentabilidad('2026-12-31', '2026-12-01'), /rango de fechas no es válido/i);
    assert.throws(() => saas.suscripciones('2026-12-31', '2026-12-01'), /rango de fechas no es válido/i);
    assert.throws(() => saas.usoPlataforma('2026-12-31', '2026-12-01'), /rango de fechas no es válido/i);

    await saas.rentabilidad('2026-12-01', '2026-12-31');
    await saas.suscripciones('2026-12-01', '2026-12-31');
    await saas.usoPlataforma('2026-12-01', '2026-12-31');

    assert.deepEqual(llamadas, ['rentabilidad', 'suscripciones', 'usoPlataforma']);
});

// ============================================================================
// T14 · Perfil propio y mejora de plan pendiente
// ============================================================================

test('T14: actualiza datos válidos, rechaza vacíos y deja mejora de plan en estado PENDIENTE', async () => {
    let guardado: unknown = null;
    let estadoRenovacion: string | null = null;
    const parqueaderoRepo = {
        actualizarDatosPropios: async (_id: number, datos: unknown) => { guardado = datos; },
        renovarSuscripcion: async (_p: number, _u: number, _d: unknown, estadoInicial: string) => {
            estadoRenovacion = estadoInicial;
            return 501;
        }
    } as unknown as IParqueaderoRepository;
    const useCase = new GestionarMiPerfilUseCase(
        parqueaderoRepo,
        {} as unknown as IUsuarioRepository,
        {} as unknown as IPlanSaasRepository,
        {} as unknown as ITurnoRepository
    );

    await assert.rejects(
        () => useCase.actualizarParqueaderoPropio(10, { nombreComercial: '  ', ciudad: 'Bogotá', direccion: 'Cll 1', telefonoContacto: '3001234567' }),
        /requeridos/i
    );
    await useCase.actualizarParqueaderoPropio(10, {
        nombreComercial: '  Parking Central  ',
        ciudad: ' Bogotá ',
        direccion: ' Cra 7 # 10 ',
        telefonoContacto: ' 3001234567 '
    });
    assert.deepEqual(guardado, {
        nombreComercial: 'Parking Central',
        ciudad: 'Bogotá',
        direccion: 'Cra 7 # 10',
        telefonoContacto: '3001234567'
    });

    const suscripcionId = await useCase.mejorarPlan(10, 5, {
        planId: 2,
        metodoPago: 'NEQUI',
        transaccionId: 'TX-UPGRADE-1'
    });
    assert.equal(suscripcionId, 501);
    assert.equal(estadoRenovacion, 'PENDIENTE');
});

// ============================================================================
// T15 · Operarios
// ============================================================================

test('T15: alta, documento duplicado, edición y cambio de estado con motivo', async () => {
    const operarios: IUsuario[] = [];
    const cambiosEstado: Array<{ estado: string; motivo: string }> = [];
    const usuarioRepo = {
        listarPorParqueadero: async () => operarios,
        buscarPorDocumento: async (_p: number, doc: string) => operarios.find((u) => u.documentoId === doc) ?? null,
        registrarOperario: async (p: number, _a: number, datos: { nombre: string; documentoId: string; telefono: string; pinHash: string }) => {
            const nuevo: IUsuario = {
                id: operarios.length + 1,
                parqueaderoId: p,
                rolId: 3,
                rolNombre: 'OPERARIO',
                nombre: datos.nombre,
                documentoId: datos.documentoId,
                telefono: datos.telefono,
                pinHash: datos.pinHash,
                intentosFallidosPin: 0,
                estado: 'ACTIVO'
            };
            operarios.push(nuevo);
            return nuevo;
        },
        actualizarOperario: async (_p: number, id: number, _a: number, datos: { nombre: string; telefono: string }) => {
            const op = operarios.find((u) => u.id === id);
            if (!op) throw new Error('No existe');
            op.nombre = datos.nombre;
            op.telefono = datos.telefono;
        },
        cambiarEstadoOperario: async (_p: number, id: number, _a: number, estado: 'ACTIVO' | 'INACTIVO', motivo: string) => {
            const op = operarios.find((u) => u.id === id);
            if (!op) throw new Error('No existe');
            op.estado = estado;
            cambiosEstado.push({ estado, motivo });
        }
    } as unknown as IUsuarioRepository;

    const useCase = new GestionarOperarioUseCase(usuarioRepo);
    const creado = await useCase.registrar(10, 1, {
        nombre: 'Carlos',
        documentoId: '12345678',
        telefono: '3001112233',
        pin: '4321'
    });
    assert.equal(creado.documentoId, '12345678');

    await assert.rejects(
        () => useCase.registrar(10, 1, {
            nombre: 'Duplicado',
            documentoId: '12345678',
            telefono: '3009998877',
            pin: '4321'
        }),
        /ya existe un usuario con ese documento/i
    );

    await useCase.actualizar(10, 1, creado.id!, { nombre: 'Carlos Actualizado', telefono: '3112223344' });
    assert.equal(operarios[0]?.nombre, 'Carlos Actualizado');

    await assert.rejects(() => useCase.cambiarEstado(10, 1, creado.id!, 'INACTIVO', '   '), /motivo/i);
    await useCase.cambiarEstado(10, 1, creado.id!, 'INACTIVO', 'Fin de contrato');
    assert.equal(operarios[0]?.estado, 'INACTIVO');
    assert.deepEqual(cambiosEstado, [{ estado: 'INACTIVO', motivo: 'Fin de contrato' }]);
});

// ============================================================================
// T16 · Calendario hábil
// ============================================================================

test('T16: agregar fecha válida, rechazar fecha inválida o motivo vacío, y eliminar', async () => {
    const dias: IDiaNoHabil[] = [];
    const repo: ICalendarioHabilRepository = {
        listar: async () => dias,
        agregar: async (_p, fecha, motivo) => {
            const nuevo = { id: dias.length + 1, fecha, motivo };
            dias.push(nuevo);
            return nuevo;
        },
        eliminar: async (_p, id) => {
            const idx = dias.findIndex((d) => d.id === id);
            if (idx >= 0) dias.splice(idx, 1);
        },
        calcularFechaPagoPresencial: async () => fechaBase
    };

    const useCase = new GestionarCalendarioHabilUseCase(repo);
    await assert.rejects(() => useCase.agregar(10, '2026-99-99', 'Festivo'), /fecha no es válida/i);
    await assert.rejects(() => useCase.agregar(10, '2026-12-25', '   '), /motivo/i);

    const agregado = await useCase.agregar(10, '2026-12-25', 'Navidad');
    assert.equal(dias.length, 1);

    await assert.rejects(() => useCase.eliminar(10, 0), /identificador no es válido/i);
    await useCase.eliminar(10, agregado.id);
    assert.equal(dias.length, 0);
});

// ============================================================================
// T17 · Configuración: límites e independencia internas vs WhatsApp
// ============================================================================

test('T17: valida límites de días/horas y mantiene independientes configuraciones internas y WhatsApp', async () => {
    const configWhatsapp: IConfiguracionMensualidad = {
        parqueaderoId: 10,
        diasGracia: 3,
        diasAvisoPrevio: 3,
        diasAvisoVencido: 5,
        horaEnvioWhatsapp: '09:00:00',
        horasPlazoPagoPresencial: 24,
        whatsappHabilitado: true
    };
    let diasInternos = 2;

    const repoWhatsapp: IConfiguracionMensualidadRepository = {
        obtener: async () => ({ ...configWhatsapp }),
        actualizar: async (_p, datos) => {
            Object.assign(configWhatsapp, datos);
            return { ...configWhatsapp };
        }
    };
    const repoInternas = {
        obtenerConfiguracion: async () => diasInternos,
        guardarConfiguracion: async (_p: number, dias: number) => { diasInternos = dias; }
    } as unknown as INotificacionesInternasRepository;

    const useCase = new GestionarConfiguracionMensualidadUseCase(repoWhatsapp);

    await assert.rejects(() => useCase.actualizar(10, { ...configWhatsapp, diasGracia: 6 }), /días de gracia/i);
    await assert.rejects(() => useCase.actualizar(10, { ...configWhatsapp, diasAvisoPrevio: 4 }), /aviso previo/i);
    await assert.rejects(() => useCase.actualizar(10, { ...configWhatsapp, diasAvisoVencido: 0 }), /aviso vencido/i);
    await assert.rejects(() => useCase.actualizar(10, { ...configWhatsapp, horaEnvioWhatsapp: '25:00' }), /hora de envío/i);
    await assert.rejects(() => useCase.actualizar(10, { ...configWhatsapp, horasPlazoPagoPresencial: 73 }), /plazo presencial/i);

    await useCase.actualizar(10, { ...configWhatsapp, diasGracia: 5, horasPlazoPagoPresencial: 48, whatsappHabilitado: false });
    assert.equal(configWhatsapp.diasGracia, 5);
    assert.equal(configWhatsapp.whatsappHabilitado, false);
    assert.equal(await repoInternas.obtenerConfiguracion(10), 2);

    await repoInternas.guardarConfiguracion(10, 4);
    assert.equal(await repoInternas.obtenerConfiguracion(10), 4);
    assert.equal(configWhatsapp.diasGracia, 5);
    assert.equal(configWhatsapp.whatsappHabilitado, false);

    // Cobros digitales: validación independiente
    const repoCobros: IConfiguracionCobrosDigitalesRepository = {
        obtener: async () => ({ parqueaderoId: 10, activo: true, nequiNumero: '3001234567' }),
        actualizar: async (_p, d) => ({ ...d, parqueaderoId: 10, activo: d.activo ?? true })
    };
    const cobrosUc = new GestionarConfiguracionCobrosUseCase(repoCobros);
    await assert.rejects(() => cobrosUc.actualizar(10, { mensajePie: 'x'.repeat(256) }), /255 caracteres/i);
});

// ============================================================================
// T18 · Cobros digitales con pasarela simulada
// ============================================================================

test('T18: método habilitado/no habilitado, tarifa ausente, intención pendiente y confirmación sin duplicar', async () => {
    const pasarela = new PasarelaCobroReferenciaService();
    const config: IConfiguracionCobrosDigitales = {
        parqueaderoId: 10,
        activo: true,
        nequiNumero: '3001234567',
        nequiAlias: '@PARKING'
    };
    const intenciones: Array<{ id: number; estado: string; referenciaExterna: string }> = [];
    const pagosPorClave = new Map<string, IPagoMensualidad>();

    const clienteRepo = {
        buscarPorId: async () => crearClienteMensual({ id: 21, activo: true }),
        crearIntencionDigital: async (parqueaderoId: number, clienteMensualId: number, monto: number, metodoPago: 'NEQUI' | 'DAVIPLATA' | 'WOMPI_BRE_B', referenciaExterna: string, _ciclo: Date, fechaExpiracion: Date) => {
            const nueva = { id: intenciones.length + 1, estado: 'PENDIENTE_PAGO_DIGITAL', referenciaExterna };
            intenciones.push(nueva);
            return {
                id: nueva.id,
                clienteMensualId,
                parqueaderoId,
                canal: 'DIGITAL' as const,
                metodoPago,
                estado: 'PENDIENTE_PAGO_DIGITAL' as const,
                monto,
                fechaExpiracion,
                referenciaExterna
            };
        },
        renovarConPago: async (datos: { clienteMensualId: number; parqueaderoId: number; monto: number; metodoPago: IPagoMensualidad['metodoPago']; idempotencyKey: string }) => {
            const existente = pagosPorClave.get(datos.idempotencyKey);
            if (existente) return existente;
            const pago: IPagoMensualidad = {
                id: pagosPorClave.size + 1,
                clienteMensualId: datos.clienteMensualId,
                parqueaderoId: datos.parqueaderoId,
                monto: datos.monto,
                metodoPago: datos.metodoPago,
                periodoPagadoInicio: new Date('2026-12-30'),
                periodoPagadoFin: new Date('2027-01-30')
            };
            pagosPorClave.set(datos.idempotencyKey, pago);
            if (intenciones[0]) intenciones[0].estado = 'PAGADA';
            return pago;
        }
    } as unknown as IClienteMensualRepository;

    const configRepo: IConfiguracionCobrosDigitalesRepository = {
        obtener: async () => config,
        actualizar: async () => config
    };
    const tarifaOkRepo = { buscarActivaPorParqueadero: async () => crearTarifa({ precioMensualidad: 50000 }) } as unknown as ITarifaRepository;
    const tarifaNullRepo = { buscarActivaPorParqueadero: async () => null } as unknown as ITarifaRepository;

    // Método no habilitado
    await assert.rejects(
        () => new CrearCobroDigitalMensualidadUseCase(clienteRepo, configRepo, tarifaOkRepo, pasarela).ejecutar(10, 21, 'DAVIPLATA'),
        /no está configurado/i
    );

    // Tarifa ausente
    await assert.rejects(
        () => new CrearCobroDigitalMensualidadUseCase(clienteRepo, configRepo, tarifaNullRepo, pasarela).ejecutar(10, 21, 'NEQUI'),
        /no existe una tarifa mensual activa/i
    );

    // Intención pendiente creada con método habilitado
    const cobro = await new CrearCobroDigitalMensualidadUseCase(clienteRepo, configRepo, tarifaOkRepo, pasarela).ejecutar(10, 21, 'NEQUI');
    assert.equal(cobro.monto, 50000);
    assert.equal(cobro.metodoPago, 'NEQUI');
    assert.equal(intenciones.length, 1);
    assert.equal(intenciones[0]?.estado, 'PENDIENTE_PAGO_DIGITAL');
    assert.match(cobro.instruccion.texto, /3001234567/);

    // Confirmación y reintento idempotente sin duplicar cobro
    const pagarUc = new RegistrarPagoMensualidadUseCase(clienteRepo, {} as unknown as ITurnoRepository, tarifaOkRepo);
    const pago1 = await pagarUc.ejecutar(5, {
        clienteMensualId: 21,
        parqueaderoId: 10,
        monto: 50000,
        metodoPago: 'NEQUI',
        canal: 'DIGITAL',
        referenciaExterna: cobro.referenciaExterna,
        idempotencyKey: `digital-${cobro.referenciaExterna}`
    });
    const pago2 = await pagarUc.ejecutar(5, {
        clienteMensualId: 21,
        parqueaderoId: 10,
        monto: 50000,
        metodoPago: 'NEQUI',
        canal: 'DIGITAL',
        referenciaExterna: cobro.referenciaExterna,
        idempotencyKey: `digital-${cobro.referenciaExterna}`
    });
    assert.equal(pago1.id, pago2.id);
    assert.equal(pagosPorClave.size, 1);
    assert.equal(intenciones[0]?.estado, 'PAGADA');
});

// ============================================================================
// T19 · WhatsApp simulado: entrega, fallo y reintento (sin envíos reales)
// ============================================================================

test('T19: entrega, fallo y reintento de notificaciones WhatsApp simuladas', async () => {
    const pendientes: INotificacionMensualidadPendiente[] = [
        {
            id: 1,
            clienteMensualId: 10,
            parqueaderoId: 10,
            nombreCliente: 'Laura',
            tratamiento: 'SRA',
            telefono: '3001111111',
            placa: 'AAA111',
            nombreParqueadero: 'Parking Test',
            fechaVencimiento: new Date('2026-12-30T00:00:00Z'),
            tipo: 'POR_VENCER_3_DIAS'
        },
        {
            id: 2,
            clienteMensualId: 11,
            parqueaderoId: 10,
            nombreCliente: 'Pedro',
            tratamiento: 'SR',
            telefono: '3002222222',
            placa: 'BBB222',
            nombreParqueadero: 'Parking Test',
            fechaVencimiento: new Date('2026-12-26T00:00:00Z'),
            tipo: 'VENCIDA_DIA_1'
        }
    ];
    const estados = new Map<number, { estado: string; intentos: number; error: string | null }>([
        [1, { estado: 'PENDIENTE', intentos: 0, error: null }],
        [2, { estado: 'PENDIENTE', intentos: 0, error: null }]
    ]);

    const notifRepo: INotificacionMensualidadRepository = {
        crearNotificacionesDelDia: async () => {},
        obtenerPendientes: async () => pendientes.filter((n) => {
            const st = estados.get(n.id);
            return st && (st.estado === 'PENDIENTE' || st.estado === 'FALLIDO') && st.intentos < 5;
        }),
        reclamarParaEnvio: async (id) => {
            const st = estados.get(id);
            if (!st || (st.estado !== 'PENDIENTE' && st.estado !== 'FALLIDO')) return false;
            st.estado = 'PROCESANDO';
            return true;
        },
        registrarEnvioExitoso: async (id) => {
            const st = estados.get(id)!;
            st.estado = 'ENVIADO';
            st.intentos += 1;
            st.error = null;
        },
        registrarFalloEnvio: async (id, error) => {
            const st = estados.get(id)!;
            st.estado = 'FALLIDO';
            st.intentos += 1;
            st.error = error;
        },
        reintentarFallo: async (id) => {
            const st = estados.get(id);
            if (!st || st.estado !== 'FALLIDO') return false;
            st.estado = 'PENDIENTE';
            st.error = null;
            return true;
        }
    };

    let fallarSegundo = true;
    const whatsappSim = {
        estaConectado: () => true,
        enviarNotificacionMensualidad: async (datos: { placa: string }) => {
            if (datos.placa === 'BBB222' && fallarSegundo) {
                throw new Error('Timeout simulado de WhatsApp');
            }
            return true;
        }
    } as unknown as IWhatsAppService;

    const enviarUc = new EnviarNotificacionesMensualidadUseCase(notifRepo, whatsappSim);
    await enviarUc.ejecutar();

    assert.deepEqual(estados.get(1), { estado: 'ENVIADO', intentos: 1, error: null });
    assert.deepEqual(estados.get(2), { estado: 'FALLIDO', intentos: 1, error: 'Timeout simulado de WhatsApp' });

    // Reintento manual del fallido y segundo intento exitoso
    const reintentarUc = new ReintentarNotificacionMensualidadUseCase(notifRepo);
    await reintentarUc.ejecutar(2, 10);
    assert.equal(estados.get(2)?.estado, 'PENDIENTE');

    fallarSegundo = false;
    await enviarUc.ejecutar();
    assert.deepEqual(estados.get(2), { estado: 'ENVIADO', intentos: 2, error: null });
});

test('T19: si WhatsApp está desconectado no reclama ni envía notificaciones', async () => {
    let reclamos = 0;
    const notifRepo = {
        crearNotificacionesDelDia: async () => { reclamos += 1; },
        obtenerPendientes: async () => [],
        reclamarParaEnvio: async () => { reclamos += 1; return false; }
    } as unknown as INotificacionMensualidadRepository;
    const whatsappOff = { estaConectado: () => false } as unknown as IWhatsAppService;

    await new EnviarNotificacionesMensualidadUseCase(notifRepo, whatsappOff).ejecutar();
    assert.equal(reclamos, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mensualidadVigenteEnFecha } from './VigenciaMensualidad.js';
import { ConsultarEstadoMensualidadQrUseCase } from '../../application/use-cases/ConsultarEstadoMensualidadQrUseCase.js';
import { GestionarMovimientoMensualQrUseCase } from '../../application/use-cases/GestionarMovimientoMensualQrUseCase.js';
import type { IClienteMensualRepository } from '../repositories/IClienteMensualRepository.js';
import type { ITicketRepository } from '../repositories/ITicketRepository.js';
import type { IClienteMensualQr } from '../types/clienteMensual.types.js';
import type { RegistrarEntradaUseCase } from '../../application/use-cases/RegistrarEntradaUseCase.js';
import type { RegistrarSalidaUseCase } from '../../application/use-cases/RegistrarSalidaUseCase.js';

function crearCliente(overrides: Partial<IClienteMensualQr> = {}): IClienteMensualQr {
    return {
        id: 1,
        parqueaderoId: 2,
        placa: 'ABC123',
        nombreCliente: 'Cliente Prueba',
        tratamiento: 'NEUTRO',
        fechaVencimiento: new Date('2026-12-30T00:00:00Z'),
        estado: 'AL_DIA',
        nombreParqueadero: 'Parqueadero Test',
        ...overrides
    };
}

function crearCasosQr(cliente: IClienteMensualQr, ahora: Date) {
    const clienteRepo = {
        buscarPorCodigoQr: async () => cliente
    } as unknown as IClienteMensualRepository;
    const ticketRepo = {
        buscarTicketActivoPorPlaca: async () => null
    } as unknown as ITicketRepository;
    const registrarEntrada = {
        ejecutar: async () => ({
            ticketId: 99,
            placa: cliente.placa,
            fechaEntrada: ahora,
            codigoQrToken: 'tok',
            qrImageBase64: 'img'
        })
    } as unknown as RegistrarEntradaUseCase;
    const registrarSalida = {} as unknown as RegistrarSalidaUseCase;

    const consulta = new ConsultarEstadoMensualidadQrUseCase(clienteRepo, ticketRepo, () => ahora);
    const movimiento = new GestionarMovimientoMensualQrUseCase(clienteRepo, ticketRepo, registrarEntrada, registrarSalida, () => ahora);

    return { consulta, movimiento };
}

test('dominio: vigencia respeta fin de día calendario en America/Bogota', () => {
    const vencimiento = new Date('2026-12-30T00:00:00Z');
    assert.equal(mensualidadVigenteEnFecha(vencimiento, 'AL_DIA', new Date('2026-12-31T04:59:59Z')), true);
    assert.equal(mensualidadVigenteEnFecha(vencimiento, 'AL_DIA', new Date('2026-12-31T05:00:00Z')), false);
});

test('dominio: fecha inválida o estado CANCELADA no son vigentes', () => {
    assert.equal(mensualidadVigenteEnFecha(new Date('invalid'), 'AL_DIA', new Date('2026-12-30T12:00:00Z')), false);
    assert.equal(mensualidadVigenteEnFecha(new Date('2026-12-30T00:00:00Z'), 'CANCELADA', new Date('2026-12-30T12:00:00Z')), false);
});

test('consulta e ingreso coinciden: vigente el 2026-12-31T04:59:59Z (23:59:59 Bogotá)', async () => {
    const ahora = new Date('2026-12-31T04:59:59Z');
    const { consulta, movimiento } = crearCasosQr(crearCliente(), ahora);

    const estado = await consulta.ejecutar('QR-1');
    assert.equal(estado.mensualidadVigente, true);

    const ingreso = await movimiento.entrada('QR-1', 2, 3);
    assert.equal(ingreso.vehiculo, 'DENTRO');
    assert.equal(ingreso.ticketId, 99);
});

test('consulta e ingreso coinciden: vencida el 2026-12-31T05:00:00Z (00:00:00 Bogotá)', async () => {
    const ahora = new Date('2026-12-31T05:00:00Z');
    const { consulta, movimiento } = crearCasosQr(crearCliente(), ahora);

    const estado = await consulta.ejecutar('QR-1');
    assert.equal(estado.mensualidadVigente, false);

    await assert.rejects(() => movimiento.entrada('QR-1', 2, 3), /VENCIDA/i);
});

test('consulta e ingreso coinciden: fecha de vencimiento inválida se considera no vigente y rechaza ingreso', async () => {
    const ahora = new Date('2026-12-30T15:00:00Z');
    const { consulta, movimiento } = crearCasosQr(crearCliente({ fechaVencimiento: new Date('invalid') }), ahora);

    const estado = await consulta.ejecutar('QR-1');
    assert.equal(estado.mensualidadVigente, false);

    await assert.rejects(() => movimiento.entrada('QR-1', 2, 3), /inválida|VENCIDA/i);
});

test('consulta e ingreso coinciden: estado CANCELADA no es vigente y rechaza ingreso', async () => {
    const ahora = new Date('2026-12-30T15:00:00Z');
    const { consulta, movimiento } = crearCasosQr(crearCliente({ estado: 'CANCELADA' }), ahora);

    const estado = await consulta.ejecutar('QR-1');
    assert.equal(estado.mensualidadVigente, false);

    await assert.rejects(() => movimiento.entrada('QR-1', 2, 3), /cancelada/i);
});

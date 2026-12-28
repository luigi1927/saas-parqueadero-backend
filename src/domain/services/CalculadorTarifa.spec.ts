import test from 'node:test';
import assert from 'node:assert/strict';
import { CalculadorTarifa } from './CalculadorTarifa.js';
import { ValidadorNocturno } from './tarifa/ValidadorNocturno.js';
import type { ITarifaConfig } from '../types/tarifa.types.js';

const basePorcentaje: ITarifaConfig = {
    precioBaseHora: 2000,
    minutosGracia: 15,
    horaInicioNocturna: '22:00:00',
    horaFinNocturna: '06:00:00',
    tipoRecargoNocturno: 'PORCENTAJE',
    valorRecargoNocturno: 20
};

const baseFijo: ITarifaConfig = {
    ...basePorcentaje,
    tipoRecargoNocturno: 'VALOR_FIJO',
    valorRecargoNocturno: 5000
};

const basePlana: ITarifaConfig = {
    ...basePorcentaje,
    tipoRecargoNocturno: 'TARIFA_PLANA_PERNOCTA',
    valorRecargoNocturno: 8000
};

// Todas las fechas usan offset explícito de Bogotá (-05:00) para independencia de la zona del servidor.
const bog = (isoLocal: string) => new Date(`${isoLocal}-05:00`);

test('entrada diurna 3h59m (19:00→22:59) NO activa recargo nocturno', () => {
    const r = CalculadorTarifa.calcular(bog('2026-12-30T19:00:00'), bog('2026-12-30T22:59:00'), basePorcentaje);
    assert.equal(r.minutosTotales, 239);
    assert.equal(r.horasACobrar, 4);
    assert.equal(r.subtotalBase, 8000);
    assert.equal(r.aplicoNocturno, false);
    assert.equal(r.recargoNocturnoAplicado, 0);
    assert.equal(r.totalAPagar, 8000);
});

test('entrada diurna 4h exactas (19:00→23:00) activa recargo solo por tramo 22:00→23:00 (1h, sin retroactividad)', () => {
    const r = CalculadorTarifa.calcular(bog('2026-12-30T19:00:00'), bog('2026-12-30T23:00:00'), basePorcentaje);
    assert.equal(r.minutosTotales, 240);
    assert.equal(r.subtotalBase, 8000);
    assert.equal(r.aplicoNocturno, true);
    // (60 / 60) * 2000 * 20% = 400
    assert.equal(r.recargoNocturnoAplicado, 400);
    assert.equal(r.totalAPagar, 8400);
});

test('entrada diurna 4h exactas (21:00→01:00) activa recargo solo por tramo 22:00→01:00 (3h)', () => {
    const r = CalculadorTarifa.calcular(bog('2026-12-30T21:00:00'), bog('2026-12-31T01:00:00'), basePorcentaje);
    assert.equal(r.minutosTotales, 240);
    assert.equal(r.subtotalBase, 8000);
    assert.equal(r.aplicoNocturno, true);
    // (180 / 60) * 2000 * 20% = 1200
    assert.equal(r.recargoNocturnoAplicado, 1200);
    assert.equal(r.totalAPagar, 9200);
});

test('entrada nocturna inmediata 22:00→22:30 cobra 30 min proporcionales', () => {
    const r = CalculadorTarifa.calcular(bog('2026-12-30T22:00:00'), bog('2026-12-30T22:30:00'), basePorcentaje);
    assert.equal(r.minutosTotales, 30);
    assert.equal(r.horasACobrar, 1);
    assert.equal(r.subtotalBase, 2000);
    assert.equal(r.aplicoNocturno, true);
    // (30 / 60) * 2000 * 20% = 200
    assert.equal(r.recargoNocturnoAplicado, 200);
    assert.equal(r.totalAPagar, 2200);
});

test('límite 06:00: 05:30→07:00 solo cobra 30 min nocturnos (05:30→06:00)', () => {
    const r = CalculadorTarifa.calcular(bog('2026-12-31T05:30:00'), bog('2026-12-31T07:00:00'), basePorcentaje);
    assert.equal(r.minutosTotales, 90);
    assert.equal(r.horasACobrar, 2);
    assert.equal(r.subtotalBase, 4000);
    assert.equal(r.aplicoNocturno, true);
    // (30 / 60) * 2000 * 20% = 200
    assert.equal(r.recargoNocturnoAplicado, 200);
    assert.equal(r.totalAPagar, 4200);
});

test('límites exactos [22:00, 06:00): 06:00→07:00 y 18:00→22:00 NO aplican recargo', () => {
    const desdeSeis = CalculadorTarifa.calcular(bog('2026-12-31T06:00:00'), bog('2026-12-31T07:00:00'), basePorcentaje);
    assert.equal(desdeSeis.aplicoNocturno, false);
    assert.equal(desdeSeis.recargoNocturnoAplicado, 0);
    assert.equal(desdeSeis.totalAPagar, 2000);

    const hastaVeintidos = CalculadorTarifa.calcular(bog('2026-12-30T18:00:00'), bog('2026-12-30T22:00:00'), basePorcentaje);
    assert.equal(hastaVeintidos.aplicoNocturno, false);
    assert.equal(hastaVeintidos.recargoNocturnoAplicado, 0);
    assert.equal(hastaVeintidos.totalAPagar, 8000);
});

test('sin solape nocturno (10:00→16:00, 6h) NO aplica recargo aunque supere 4h', () => {
    const r = CalculadorTarifa.calcular(bog('2026-12-30T10:00:00'), bog('2026-12-30T16:00:00'), basePorcentaje);
    assert.equal(r.minutosTotales, 360);
    assert.equal(r.horasACobrar, 6);
    assert.equal(r.subtotalBase, 12000);
    assert.equal(r.aplicoNocturno, false);
    assert.equal(r.recargoNocturnoAplicado, 0);
    assert.equal(r.totalAPagar, 12000);
});

test('VALOR_FIJO se aplica una vez por noche elegible', () => {
    const unaNoche = CalculadorTarifa.calcular(bog('2026-12-30T19:00:00'), bog('2026-12-30T23:00:00'), baseFijo);
    assert.equal(unaNoche.aplicoNocturno, true);
    assert.equal(unaNoche.recargoNocturnoAplicado, 5000);
    assert.equal(unaNoche.totalAPagar, 8000 + 5000);

    const dosNoches = CalculadorTarifa.calcular(bog('2026-12-30T19:00:00'), bog('2027-01-01T01:00:00'), baseFijo);
    assert.equal(dosNoches.minutosTotales, 1800);
    assert.equal(dosNoches.subtotalBase, 60000);
    assert.equal(dosNoches.aplicoNocturno, true);
    assert.equal(dosNoches.recargoNocturnoAplicado, 10000);
    assert.equal(dosNoches.totalAPagar, 70000);
});

test('TARIFA_PLANA_PERNOCTA se aplica una vez por noche elegible', () => {
    const dosNoches = CalculadorTarifa.calcular(bog('2026-12-30T22:00:00'), bog('2027-01-01T07:00:00'), basePlana);
    assert.equal(dosNoches.minutosTotales, 1980);
    assert.equal(dosNoches.horasACobrar, 33);
    assert.equal(dosNoches.subtotalBase, 66000);
    assert.equal(dosNoches.aplicoNocturno, true);
    assert.equal(dosNoches.recargoNocturnoAplicado, 16000);
    assert.equal(dosNoches.totalAPagar, 82000);
});

test('PORCENTAJE en varias noches cobra proporcional por minuto solo en tramos nocturnos', () => {
    // Noche 1: 22:00→06:00 = 480 min; Noche 2: 22:00→01:00 = 180 min => 660 min (11h)
    const r = CalculadorTarifa.calcular(bog('2026-12-30T19:00:00'), bog('2027-01-01T01:00:00'), basePorcentaje);
    assert.equal(r.subtotalBase, 60000);
    assert.equal(r.aplicoNocturno, true);
    // (660 / 60) * 2000 * 20% = 4400
    assert.equal(r.recargoNocturnoAplicado, 4400);
    assert.equal(r.totalAPagar, 64400);
});

test('evaluación usa America/Bogota y no la zona del servidor (UTC)', () => {
    // 2026-12-31T03:00:00Z = 2026-12-30 22:00:00 Bogotá; 04:00:00Z = 23:00:00 Bogotá
    const ev = ValidadorNocturno.evaluar(
        new Date('2026-12-31T03:00:00Z'),
        new Date('2026-12-31T04:00:00Z'),
        '22:00:00',
        '06:00:00',
        60
    );
    assert.equal(ev.aplicoNocturno, true);
    assert.equal(ev.entradaEnFranjaNocturna, true);
    assert.equal(ev.nochesElegibles, 1);
    assert.equal(ev.minutosNocturnosElegibles, 60);
});

test('franja dentro del mismo día (14:00→18:00) funciona correctamente', () => {
    const r = CalculadorTarifa.calcular(
        bog('2026-12-30T14:30:00'),
        bog('2026-12-30T15:30:00'),
        { ...basePorcentaje, horaInicioNocturna: '14:00:00', horaFinNocturna: '18:00:00' }
    );
    assert.equal(r.aplicoNocturno, true);
    // (60 / 60) * 2000 * 20% = 400
    assert.equal(r.recargoNocturnoAplicado, 400);
    assert.equal(r.totalAPagar, 2400);
});

import { fechaCalendario } from './RecordatorioInternoMensualidad.js';

export function mensualidadVigenteEnFecha(vencimiento: Date, estado: string, ahora = new Date()): boolean {
    if (estado === 'CANCELADA' || !Number.isFinite(vencimiento.getTime()) || !Number.isFinite(ahora.getTime())) {
        return false;
    }
    // La fecha SQL DATE llega como medianoche UTC y representa un día completo.
    return vencimiento.toISOString().slice(0, 10) >= fechaCalendario(ahora);
}

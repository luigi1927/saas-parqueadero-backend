export interface IEvaluacionNocturna {
    aplicoNocturno: boolean;
    minutosNocturnosElegibles: number;
    nochesElegibles: number;
    entradaEnFranjaNocturna: boolean;
}

const UMBRAL_ACTIVACION_DIURNA_MINUTOS = 240;
const MS_POR_MINUTO = 60_000;
const MS_POR_DIA = 86_400_000;
const ZONA_DEFAULT = 'America/Bogota';

const formateadores = new Map<string, Intl.DateTimeFormat>();

function obtenerFormateador(zona: string): Intl.DateTimeFormat {
    let fmt = formateadores.get(zona);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat('en-CA', {
            timeZone: zona,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
        formateadores.set(zona, fmt);
    }
    return fmt;
}

interface PartesLocales {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
}

function obtenerPartesLocales(ms: number, zona: string): PartesLocales {
    const partes = obtenerFormateador(zona).formatToParts(new Date(ms));
    const leer = (tipo: string) => Number(partes.find(p => p.type === tipo)?.value ?? 0);
    const hour = leer('hour');
    return {
        year: leer('year'),
        month: leer('month'),
        day: leer('day'),
        hour: hour === 24 ? 0 : hour,
        minute: leer('minute'),
        second: leer('second')
    };
}

function offsetZonaMs(ms: number, zona: string): number {
    const p = obtenerPartesLocales(ms, zona);
    const localComoUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return localComoUtc - Math.floor(ms / 1000) * 1000;
}

function localADiaUtc(year: number, month: number, day: number): number {
    return Date.UTC(year, month - 1, day);
}

function localASegundosUtc(diaUtc: number, segundosDelDia: number, zona: string): number {
    const base = diaUtc + segundosDelDia * 1000;
    const primero = base - offsetZonaMs(base, zona);
    return base - offsetZonaMs(primero, zona);
}

function parsearHoraASegundos(hora: string): number | null {
    const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hora.trim());
    if (!match) return null;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    const ss = Number(match[3] ?? 0);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
    return hh * 3600 + mm * 60 + ss;
}

const SIN_RECARGO: IEvaluacionNocturna = {
    aplicoNocturno: false,
    minutosNocturnosElegibles: 0,
    nochesElegibles: 0,
    entradaEnFranjaNocturna: false
};

export class ValidadorNocturno {
    static evaluar(
        fechaEntrada: Date | string,
        fechaSalida: Date | string,
        horaInicioNocturna: string,
        horaFinNocturna: string,
        minutosTotales: number,
        zona = ZONA_DEFAULT
    ): IEvaluacionNocturna {
        const entrada = new Date(fechaEntrada);
        const salida = new Date(fechaSalida);
        const entradaMs = entrada.getTime();
        const salidaMs = salida.getTime();

        if (!Number.isFinite(entradaMs) || !Number.isFinite(salidaMs) || salidaMs <= entradaMs) {
            return { ...SIN_RECARGO };
        }

        const inicioSeg = parsearHoraASegundos(horaInicioNocturna);
        const finSeg = parsearHoraASegundos(horaFinNocturna);
        if (inicioSeg === null || finSeg === null || inicioSeg === finSeg) {
            return { ...SIN_RECARGO };
        }

        const cruzaMedianoche = inicioSeg > finSeg;
        const pEntrada = obtenerPartesLocales(entradaMs, zona);
        const pSalida = obtenerPartesLocales(salidaMs, zona);
        const primerDia = localADiaUtc(pEntrada.year, pEntrada.month, pEntrada.day) - MS_POR_DIA;
        const ultimoDia = localADiaUtc(pSalida.year, pSalida.month, pSalida.day);

        let entradaEnFranjaNocturna = false;
        let nochesElegibles = 0;
        let totalSolapeMs = 0;

        for (let dia = primerDia; dia <= ultimoDia; dia += MS_POR_DIA) {
            const ventanaInicio = localASegundosUtc(dia, inicioSeg, zona);
            const ventanaFin = localASegundosUtc(cruzaMedianoche ? dia + MS_POR_DIA : dia, finSeg, zona);

            if (entradaMs >= ventanaInicio && entradaMs < ventanaFin) {
                entradaEnFranjaNocturna = true;
            }

            const solapeInicio = Math.max(entradaMs, ventanaInicio);
            const solapeFin = Math.min(salidaMs, ventanaFin);
            if (solapeFin > solapeInicio) {
                nochesElegibles += 1;
                totalSolapeMs += solapeFin - solapeInicio;
            }
        }

        if (nochesElegibles === 0) {
            return { ...SIN_RECARGO, entradaEnFranjaNocturna };
        }

        if (!entradaEnFranjaNocturna && minutosTotales < UMBRAL_ACTIVACION_DIURNA_MINUTOS) {
            return { ...SIN_RECARGO, entradaEnFranjaNocturna };
        }

        return {
            aplicoNocturno: true,
            minutosNocturnosElegibles: Math.ceil(totalSolapeMs / MS_POR_MINUTO),
            nochesElegibles,
            entradaEnFranjaNocturna
        };
    }

    static aplica(
        fechaEntrada: Date | string,
        fechaSalida: Date | string,
        horaInicioNocturna: string,
        horaFinNocturna: string,
        minutosTotales: number,
        zona = ZONA_DEFAULT
    ): boolean {
        return this.evaluar(fechaEntrada, fechaSalida, horaInicioNocturna, horaFinNocturna, minutosTotales, zona).aplicoNocturno;
    }
}

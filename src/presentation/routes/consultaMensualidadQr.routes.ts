import { Router } from 'express';
import { MySQLNotificacionesInternasRepository } from '../../infrastructure/repositories/MySQLNotificacionesInternasRepository.js';
import { MySQLClienteMensualRepository } from '../../infrastructure/repositories/MySQLClienteMensualRepository.js';
import { MySQLTicketRepository } from '../../infrastructure/repositories/MySQLTicketRepository.js';
import { ConsultarEstadoMensualidadQrUseCase } from '../../application/use-cases/ConsultarEstadoMensualidadQrUseCase.js';
export { mensualidadVigenteEnFecha } from '../../domain/services/VigenciaMensualidad.js';

const router: Router = Router();
const repo = new MySQLNotificacionesInternasRepository();
const consultarEstadoQr = new ConsultarEstadoMensualidadQrUseCase(new MySQLClienteMensualRepository(), new MySQLTicketRepository());
router.get('/:codigo', async (req, res) => {
    try {
        const codigo = req.params.codigo?.trim();
        if (!codigo) { res.status(400).json({ error: 'Código QR requerido.' }); return; }
        const data = await consultarEstadoQr.ejecutar(codigo);
        const avisoVencimiento = await repo.consultarQr(codigo);
        res.json({ data: { ...data, avisoVencimiento } });
    } catch (error: unknown) {
        if (error instanceof Error && error.message === 'El código QR no corresponde a una mensualidad registrada.') {
            res.status(404).json({ error: error.message }); return;
        }
        res.status(500).json({ error: error instanceof Error ? error.message : 'No fue posible consultar la mensualidad.' });
    }
});
export default router;

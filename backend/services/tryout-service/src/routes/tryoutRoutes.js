import { Router } from 'express';
import {
  getNextTryoutNo,
  getDashboardStats,
  getTrialRuns,
  getTrialRunById,
  createTrialRun,
  updateTrialRun,
  deleteTrialRun,
  uploadAttachments,
  getBinaryAttachment,
  getBinaryAttachmentByFilename,
} from '../controllers/tryoutController.js';
import { uploadMemory } from '../../../shared/binaryStorage.js';
import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();
router.use(authenticateUser);

// Binary file uploads & streaming
router.post('/upload', uploadMemory.array('files', 20), uploadAttachments);
router.get('/attachments/binary/:id', getBinaryAttachment);
router.get('/attachments/binary/file/:filename', getBinaryAttachmentByFilename);
router.get('/attachments/:id', getBinaryAttachment);
router.get('/attachments/file/:filename', getBinaryAttachmentByFilename);

// Sequential ID & Dashboard
router.get('/next-req-no', getNextTryoutNo);
router.get('/next-id', getNextTryoutNo);
router.get('/dashboard', getDashboardStats);

// Tryout CRUD
router.get('/trials', getTrialRuns);
router.get('/trials/:id', getTrialRunById);
router.post('/trials', createTrialRun);
router.put('/trials/:id', updateTrialRun);
router.delete('/trials/:id', deleteTrialRun);

export default router;

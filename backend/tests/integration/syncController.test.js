import { describe, it, expect, beforeEach, vi } from 'vitest';
import { syncController } from '../../src/services/syncController.js';
import { downloadService } from '../../src/services/downloadService.js';
import { uploadService } from '../../src/services/uploadService.js';
import { autoSyncService } from '../../src/services/autoSyncService.js';
import { desossaMiudosUploadService } from '../../src/services/desossaMiudosUploadService.js';

vi.mock('../../src/services/downloadService.js');
vi.mock('../../src/services/uploadService.js');
vi.mock('../../src/services/desossaMiudosUploadService.js');

describe('SyncController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve executar download com lock', async () => {
    downloadService.downloadData.mockResolvedValue({
      success: true,
      pedidos: 10,
      itens: 20,
    });

    const result = await syncController.executeDownload();

    expect(result.success).toBe(true);
    expect(result.pedidos).toBe(10);
    expect(downloadService.downloadData).toHaveBeenCalledTimes(1);
  });

  it('deve executar upload com lock', async () => {
    uploadService.uploadData.mockResolvedValue({
      success: true,
      embarques: 5,
      caixas: 15,
    });
    desossaMiudosUploadService.uploadDesossaMiudos.mockResolvedValue({
      success: true,
      desossa: 3,
      miudos: 8,
    });

    const result = await syncController.executeUpload();

    expect(result.success).toBe(true);
    expect(result.embarques).toBe(5);
    expect(uploadService.uploadData).toHaveBeenCalledTimes(1);
    expect(desossaMiudosUploadService.uploadDesossaMiudos).toHaveBeenCalledTimes(1);
  });

  it('deve executar full sync (download + upload)', async () => {
    downloadService.downloadData.mockResolvedValue({
      success: true,
      pedidos: 10,
    });
    uploadService.uploadData.mockResolvedValue({
      success: true,
      embarques: 5,
    });
    desossaMiudosUploadService.uploadDesossaMiudos.mockResolvedValue({
      success: true,
      desossa: 3,
      miudos: 8,
    });

    const result = await syncController.executeFullSync();

    expect(result.success).toBe(true);
    expect(result.download.success).toBe(true);
    expect(result.upload.success).toBe(true);
    expect(downloadService.downloadData).toHaveBeenCalledTimes(1);
    expect(uploadService.uploadData).toHaveBeenCalledTimes(1);
    expect(desossaMiudosUploadService.uploadDesossaMiudos).toHaveBeenCalledTimes(1);
  });

  it('deve retornar erro se download falhar no full sync', async () => {
    downloadService.downloadData.mockRejectedValue(new Error('Download failed'));

    await expect(syncController.executeFullSync()).rejects.toThrow('Download failed');
    expect(uploadService.uploadData).not.toHaveBeenCalled();
  });
});

describe('AutoSyncService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    autoSyncService.stop();
  });

  it('deve retornar status correto', () => {
    const status = autoSyncService.getStatus();

    expect(status).toHaveProperty('enabled');
    expect(status).toHaveProperty('running');
    expect(status).toHaveProperty('intervalMinutes');
    expect(status).toHaveProperty('lastRun');
    expect(status).toHaveProperty('nextRun');
  });

  it('deve iniciar e parar agendamento', () => {
    autoSyncService.start();
    const status = autoSyncService.getStatus();
    expect(status.enabled).toBe(true);

    autoSyncService.stop();
    const statusAfterStop = autoSyncService.getStatus();
    expect(statusAfterStop.enabled).toBe(false);
  });
});
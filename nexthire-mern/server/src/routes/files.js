import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import sharp from 'sharp';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { validId } from '../lib/validation.js';
import { assert, HttpError } from '../lib/errors.js';
import { fileBucket, fileCollection, storeFile, fileAccess } from '../lib/files.js';

export const filesRouter = Router();
const limiter = rateLimit({
  windowMs: 15 * 60000,
  limit: 30,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const upload = (max) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: max, files: 1, fields: 0, parts: 1 },
  }).single('file');
filesRouter.post(
  '/resume',
  requireAuth,
  requireRole('candidate'),
  limiter,
  upload(5 * 1024 * 1024),
  async (req, res) => {
    assert(req.file, 400, 'Choose a PDF CV to upload.');
    const bytes = req.file.buffer;
    assert(
      bytes.subarray(0, 5).toString() === '%PDF-' &&
        bytes.subarray(Math.max(0, bytes.length - 2048)).includes(Buffer.from('%%EOF')),
      400,
      'Use a PDF document, up to 5 MB.',
    );
    const name =
      req.file.originalname
        .replace(/[/\\\x00-\x1f\x7f]/g, '_')
        .slice(0, 160)
        .replace(/\.pdf$/i, '') + '.pdf';
    const file = await storeFile(bytes, name, 'application/pdf', req.user._id, 'resume');
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { resumeFile: file } },
      { returnDocument: 'after' },
    );
    res
      .status(201)
      .json({
        user,
        file,
        message:
          'CV uploaded. Only you and authorised reviewers of applications using this CV can download it.',
      });
  },
);
filesRouter.delete('/resume', requireAuth, requireRole('candidate'), async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $unset: { resumeFile: 1 } });
  res.json({
    message: 'CV removed from your profile. Existing applications keep their submitted CV.',
  });
});
filesRouter.post('/avatar', requireAuth, limiter, upload(3 * 1024 * 1024), async (req, res) => {
  assert(req.file, 400, 'Choose a PNG, JPEG or WebP image.');
  let bytes;
  try {
    const image = sharp(req.file.buffer, { limitInputPixels: 20000000, failOn: 'error' });
    const meta = await image.metadata();
    assert(['jpeg', 'png', 'webp'].includes(meta.format), 400, 'Use a PNG, JPEG or WebP image.');
    bytes = await image
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(
      400,
      'This image could not be processed. Use a PNG, JPEG or WebP up to 3 MB and 20 million pixels.',
    );
  }
  const file = await storeFile(bytes, 'profile.webp', 'image/webp', req.user._id, 'avatar');
  const previous = req.user.avatarFile?.fileId;
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { avatarFile: file } },
    { returnDocument: 'after' },
  );
  if (previous)
    await fileBucket()
      .delete(previous)
      .catch(() => {});
  res.status(201).json({ user, file, message: 'Profile photo updated.' });
});
filesRouter.delete('/avatar', requireAuth, async (req, res) => {
  const previous = req.user.avatarFile?.fileId;
  await User.updateOne({ _id: req.user._id }, { $unset: { avatarFile: 1 } });
  if (previous)
    await fileBucket()
      .delete(previous)
      .catch(() => {});
  res.json({ message: 'Profile photo removed.' });
});
filesRouter.get('/:id', optionalAuth, async (req, res) => {
  const file = await fileCollection().findOne({
    _id: new mongoose.Types.ObjectId(validId(req.params.id)),
  });
  assert(
    file && (await fileAccess(file, req.user)),
    404,
    'This file is unavailable or you do not have permission to view it.',
  );
  res.set({
    'Content-Type': file.metadata.mime,
    'Content-Length': String(file.length),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  if (file.metadata.kind === 'resume') res.attachment(file.filename);
  try {
    await pipeline(fileBucket().openDownloadStream(file._id), res);
  } catch (error) {
    if (!res.headersSent) throw error;
  }
});

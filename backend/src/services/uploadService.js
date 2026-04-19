const { PutObjectCommand } = require('@aws-sdk/client-s3');
const { v4: uuidv4 } = require('uuid');

const { s3 } = require('../config/aws');
const env = require('../config/env');
const httpError = require('../utils/httpError');

function sanitizeFileName(fileName) {
  return (fileName || 'file')
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/-+/g, '-');
}

async function uploadCandidateImage(file) {
  if (!env.S3_BUCKET) {
    throw httpError(500, 'S3 bucket is not configured.');
  }

  if (!file) {
    throw httpError(400, 'Image file is required.');
  }

  const safeName = sanitizeFileName(file.originalname);
  const key = `candidates/${Date.now()}-${uuidv4()}-${safeName}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    }),
  );

  const imageUrl = `https://${env.S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${key}`;

  return {
    key,
    imageUrl,
  };
}

module.exports = {
  uploadCandidateImage,
};

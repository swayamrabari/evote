const {
  PutCommand,
  ScanCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const { v4: uuidv4 } = require('uuid');

const { ddb } = require('../config/aws');
const env = require('../config/env');
const { ADMIN, VOTER } = require('../constants/roles');
const { hashPassword, comparePassword } = require('../utils/password');
const httpError = require('../utils/httpError');

function isAdminEmail(email) {
  return env.ADMIN_EMAILS.includes((email || '').trim().toLowerCase());
}

function normalizeEmail(email) {
  return (email || '').trim().toLowerCase();
}

async function getUserByEmail(email) {
  const normalizedEmail = normalizeEmail(email);

  let lastEvaluatedKey;
  do {
    const result = await ddb.send(
      new ScanCommand({
        TableName: env.USERS_TABLE,
        FilterExpression: '#email = :email',
        ExpressionAttributeNames: {
          '#email': 'email',
        },
        ExpressionAttributeValues: {
          ':email': normalizedEmail,
        },
        ExclusiveStartKey: lastEvaluatedKey,
      }),
    );

    if (result.Items && result.Items.length > 0) {
      return result.Items[0];
    }

    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return null;
}

async function createUser({ name, email, password }) {
  const normalizedEmail = normalizeEmail(email);
  const role = isAdminEmail(normalizedEmail) ? ADMIN : VOTER;

  const existingUser = await getUserByEmail(normalizedEmail);
  if (existingUser) {
    throw httpError(409, 'User already exists for this email.');
  }

  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  const user = {
    userId: uuidv4(),
    name: (name || '').trim(),
    email: normalizedEmail,
    passwordHash,
    role,
    createdAt: now,
    updatedAt: now,
  };

  await ddb.send(
    new PutCommand({
      TableName: env.USERS_TABLE,
      Item: user,
      ConditionExpression: 'attribute_not_exists(userId)',
    }),
  );

  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

async function loginUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await getUserByEmail(normalizedEmail);

  if (!user) {
    throw httpError(401, 'Invalid email or password.');
  }

  const matched = await comparePassword(password, user.passwordHash);
  if (!matched) {
    throw httpError(401, 'Invalid email or password.');
  }

  const shouldBeAdmin = isAdminEmail(user.email);
  const effectiveRole = shouldBeAdmin ? ADMIN : VOTER;

  if (user.role !== effectiveRole) {
    await ddb.send(
      new UpdateCommand({
        TableName: env.USERS_TABLE,
        Key: { userId: user.userId },
        UpdateExpression: 'SET #role = :role, updatedAt = :updatedAt',
        ExpressionAttributeNames: {
          '#role': 'role',
        },
        ExpressionAttributeValues: {
          ':role': effectiveRole,
          ':updatedAt': new Date().toISOString(),
        },
      }),
    );
  }

  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    role: effectiveRole,
  };
}

module.exports = {
  createUser,
  loginUser,
  getUserByEmail,
};

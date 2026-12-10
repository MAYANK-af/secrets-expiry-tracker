const express = require('express');
const { body, param, query } = require('express-validator');
const secretsController = require('../controllers/secretsController');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();
const SECRET_TYPES = ['api_key', 'tls_cert', 'token', 'db_password'];
const ALERT_STATUSES = ['Expired', 'Critical', 'Warning'];

const metadataValidators = [
  body('name').isString().trim().notEmpty().withMessage('name is required.'),
  body('type').isIn(SECRET_TYPES).withMessage('type is invalid.'),
  body('owner').isString().trim().notEmpty().withMessage('owner is required.'),
  body('environment').isString().trim().notEmpty().withMessage('environment is required.'),
  body('expiryDate').isISO8601().withMessage('expiryDate must be a valid ISO 8601 date.'),
  body('usedIn').optional().isArray().withMessage('usedIn must be an array of strings.'),
  body('usedIn.*').optional().isString().withMessage('Each usedIn value must be a string.'),
  body('notes').optional().isString().withMessage('notes must be a string.'),
  body('alertsSent').optional().isArray().withMessage('alertsSent must be an array.'),
  body('alertsSent.*')
    .optional()
    .isIn(ALERT_STATUSES)
    .withMessage('alertsSent contains an invalid status.')
];

const idValidator = param('id').isMongoId().withMessage('id must be a valid MongoDB id.');

router.post('/', metadataValidators, validateRequest, secretsController.createSecret);
router.get(
  '/',
  [
    query('status')
      .optional()
      .isIn(['Expired', 'Critical', 'Warning', 'Healthy'])
      .withMessage('status is invalid.'),
    query('owner').optional().isString(),
    query('environment').optional().isString(),
    query('type').optional().isIn(SECRET_TYPES).withMessage('type is invalid.')
  ],
  validateRequest,
  secretsController.getSecrets
);
router.get('/summary', secretsController.getSummary);
router.get('/:id', idValidator, validateRequest, secretsController.getSecret);
router.put(
  '/:id',
  [idValidator, ...metadataValidators],
  validateRequest,
  secretsController.replaceSecret
);
router.delete('/:id', idValidator, validateRequest, secretsController.deleteSecret);
router.patch(
  '/:id/renew',
  [
    idValidator,
    body('expiryDate').isISO8601().withMessage('expiryDate must be a valid ISO 8601 date.')
  ],
  validateRequest,
  secretsController.renewSecret
);

module.exports = router;

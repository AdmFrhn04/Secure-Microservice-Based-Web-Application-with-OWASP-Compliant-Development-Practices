const { body, validationResult } = require('express-validator');

function getErrors(req) {
  const r = {};
  validationResult(req).array().forEach(e => { r[e.path] = e.msg; });
  return r;
}
function hasErrors(req) { return !validationResult(req).isEmpty(); }

const registerRules = [
  body('username').trim().matches(/^[a-zA-Z0-9_]{3,30}$/).withMessage('Username: 3-30 chars, letters/numbers/underscore only'),
  body('email').trim().normalizeEmail().isEmail().withMessage('Enter a valid email'),
  body('firstName').trim().matches(/^[a-zA-Z\s\-]{1,50}$/).withMessage('Name: letters, spaces, hyphens only'),
  body('lastName').trim().matches(/^[a-zA-Z\s\-]{1,50}$/).withMessage('Name: letters, spaces, hyphens only'),
  body('password').isLength({min:10}).withMessage('Password: min 10 characters')
    .matches(/^(?=.*[A-Za-z])(?=.*\d)/).withMessage('Password must contain a letter and a number'),
  body('confirmPassword').custom((v,{req})=>v===req.body.password).withMessage('Passwords do not match'),
];

const loginRules = [
  body('username').trim().notEmpty().withMessage('Username required'),
  body('password').notEmpty().withMessage('Password required'),
];

const bookingRules = [
  body('serviceId').notEmpty().withMessage('Select a service'),
  body('bookingDate').notEmpty().withMessage('Date required').isDate().withMessage('Invalid date')
    .custom(v => { if (new Date(v) < new Date(new Date().toDateString())) throw new Error('Date cannot be in the past'); return true; }),
  body('bookingTime').notEmpty().withMessage('Time required'),
  body('notes').optional().isLength({max:500}).withMessage('Max 500 characters')
    .customSanitizer(v => v ? v.replace(/<[^>]*>/g,'').trim() : ''),
];

const profileRules = [
  body('firstName').optional().trim().matches(/^[a-zA-Z\s\-]{0,50}$/).withMessage('Letters, spaces, hyphens only'),
  body('lastName').optional().trim().matches(/^[a-zA-Z\s\-]{0,50}$/).withMessage('Letters, spaces, hyphens only'),
  body('phone').optional().trim().matches(/^(\+?[0-9]{9,15})?$/).withMessage('Phone: 9-15 digits'),
  body('bio').optional().trim().isLength({max:300}).withMessage('Max 300 characters'),
];

module.exports = { registerRules, loginRules, bookingRules, profileRules, getErrors, hasErrors };

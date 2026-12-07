'use strict';
// Vercel function. All logic lives in lib/ so the local and EC2 server share it.
module.exports = require('../lib/handler').translate;

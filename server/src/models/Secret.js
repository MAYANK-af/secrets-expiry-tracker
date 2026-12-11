const mongoose = require('mongoose');

const ALERT_STATUSES = ['Expired', 'Critical', 'Warning', '30', '7', '1'];

const secretSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: ['api_key', 'tls_cert', 'token', 'db_password']
    },
    owner: { type: String, required: true, trim: true },
    environment: { type: String, required: true, trim: true },
    expiryDate: { type: Date, required: true },
    usedIn: { type: [String], default: [] },
    notes: { type: String, default: '' },
    alertsSent: {
      type: [{ type: String, enum: ALERT_STATUSES }],
      default: []
    }
  },
  {
    timestamps: true,
    strict: 'throw',
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

secretSchema.index({ name: 1, environment: 1 }, { unique: true });

module.exports = mongoose.model('Secret', secretSchema);

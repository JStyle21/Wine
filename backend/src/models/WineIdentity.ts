import mongoose, { Schema } from 'mongoose';
const schema = new Schema({
  _id: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  key: { type: String, required: true },
  name: { type: String, required: true },
  aliases: { type: [String], required: true },
  aliasKeys: { type: [String], required: true },
  wineType: String,
  style: String,
  country: String,
  producerAliases: [String],
  reviewed: { type: Boolean, default: false },
}, { collection: 'wineIdentities' });
schema.index({ user: 1, key: 1 }, { unique: true });
schema.index({ user: 1, aliasKeys: 1 });
export default mongoose.model('WineIdentity', schema);

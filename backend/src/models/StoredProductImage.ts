import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  _id: { type: Schema.Types.ObjectId, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  picture: { type: String, required: true },
}, { collection: 'productImages' });

export default mongoose.model('StoredProductImage', schema);

import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  _id: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  sourceUrl: { type: String, required: true },
  picture: String,
}, { collection: 'projectOfferImages' });

export default mongoose.model('ProjectOfferImage', schema);

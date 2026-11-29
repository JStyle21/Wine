import mongoose, { Schema, Document } from 'mongoose';
import { PickupEstimate, isValidDateOnly } from '../utils/pickupEstimate';

export interface IProduct extends Document {
  name: string;
  aliases?: string[];
  mergedProductIds?: string[];
  wineIdentityId?: string;
  description?: string;
  importMetadata?: {
    id?: string;
    notes?: string;
    tags?: string[];
    projectDate?: string;
    projectDateSource?: string;
    orderStatus?: string;
    orderStatusUpdatedAt?: string;
    orderStatusSource?: string;
  };
  price?: number;
  quantityBought?: number; // Number of purchased units/packs, not remaining stock
  liked: boolean;
  bought: boolean;
  type?: string; // whisky, wine, etc.
  country?: string;
  nonAlcoholic?: boolean;
  grapeType?: string[]; // only for wine
  vintageYear?: number;
  eventDate?: string;
  eventCompleted?: boolean;
  wineType?: string; // only for wine
  kosher?: boolean; // only for wine
  alcoholPercent?: number; // alcohol percentage
  dateOfPurchase?: Date;
  picture?: string;
  projectImageId?: string;
  hasStoredPicture?: boolean;
  storedPictureSignature?: string; // base64 encoded image data
  url?: string; // product URL
  tags?: string[]; // project names, custom tags
  // New fields
  pickupRange?: string; // e.g., "Feb-March"
  pickupEstimate?: PickupEstimate; // User's typical 2–3 calendar month window, not a supplier commitment
  estimatedPickupDate?: string; // User-entered estimate, not an actual collection date
  pickupStatus?: boolean; // picked up or not
  reviewed?: boolean; // reviewed checkbox
  interested?: boolean; // interested checkbox
  stock?: number; // how many in stock
  createdAt?: Date;
  updatedAt?: Date;
  user: mongoose.Types.ObjectId; // owner of this product
}

const ProductSchema: Schema = new Schema({
  name: { type: String, required: true, index: true },
  aliases: { type: [String], default: undefined },
  mergedProductIds: { type: [String], default: undefined },
  wineIdentityId: { type: String, index: true },
  description: { type: String, required: false },
  importMetadata: {
    type: new Schema({
      id: String,
      notes: String,
      tags: [String],
      projectDate: String,
      projectDateSource: String,
      orderStatus: { type: String, maxlength: 120 },
      orderStatusUpdatedAt: String,
      orderStatusSource: String,
    }, { _id: false }),
    default: undefined,
  },
  price: { type: Number, required: false },
  quantityBought: { type: Number, required: false, min: 1 },
  liked: { type: Boolean, default: false },
  bought: { type: Boolean, default: false },
  type: { type: String, required: false }, // whisky, wine, etc.
  country: { type: String, required: false },
  nonAlcoholic: { type: Boolean, required: false },
  grapeType: { type: [String], required: false }, // only for wine
  vintageYear: {
    type: Number,
    validate: {
      validator: (value: number | null | undefined) => value == null || (Number.isInteger(value) && value >= 1800 && value <= new Date().getFullYear() + 1),
      message: 'Year must be an integer between 1800 and next year',
    },
  },
  eventDate: {
    type: String,
    validate: { validator: (value: string | null | undefined) => value == null || isValidDateOnly(value), message: 'Invalid event date' },
  },
  eventCompleted: { type: Boolean, default: false },
  wineType: { type: String, required: false }, // only for wine
  kosher: { type: Boolean, default: false }, // only for wine
  alcoholPercent: { type: Number, required: false }, // alcohol percentage
  dateOfPurchase: { type: Date, required: false },
  picture: { type: String, required: false }, // base64 encoded image data
  projectImageId: String,
  hasStoredPicture: { type: Boolean, required: false },
  storedPictureSignature: { type: String, required: false },
  url: { type: String, required: false }, // product URL
  tags: { type: [String], required: false }, // project names, custom tags
  // New fields
  pickupRange: { type: String, required: false }, // e.g., "Feb-March"
  estimatedPickupDate: {
    type: String,
    validate: { validator: (value: string | null | undefined) => value == null || isValidDateOnly(value), message: 'Invalid estimated pickup date' },
  },
  pickupEstimate: {
    type: new Schema({ start: String, end: String, basisDate: String, basis: { type: String, enum: ['project', 'purchase'] } }, { _id: false }),
    default: undefined,
  },
  pickupStatus: { type: Boolean, default: false }, // picked up or not
  reviewed: { type: Boolean, default: false }, // reviewed checkbox
  interested: { type: Boolean, default: false }, // interested checkbox
  stock: { type: Number, required: false, min: 0 }, // how many in stock
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // owner
}, { timestamps: true });

// Compound index for unique name per user
ProductSchema.index({ name: 1, user: 1 }, { unique: true });
ProductSchema.index({ user: 1, createdAt: -1 });
ProductSchema.index({ user: 1, bought: 1, createdAt: -1 });
ProductSchema.index({ user: 1, stock: 1 });
ProductSchema.index({ user: 1, liked: 1 });
ProductSchema.index({ user: 1, mergedProductIds: 1 });

ProductSchema.index({ name: 'text', description: 'text', grapeType: 'text', tags: 'text' });

export default mongoose.model<IProduct>('Product', ProductSchema);

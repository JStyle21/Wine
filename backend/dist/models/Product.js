"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const pickupEstimate_1 = require("../utils/pickupEstimate");
const ProductSchema = new mongoose_1.Schema({
    name: { type: String, required: true, index: true },
    aliases: { type: [String], default: undefined },
    mergedProductIds: { type: [String], default: undefined },
    wineIdentityId: { type: String, index: true },
    description: { type: String, required: false },
    importMetadata: {
        type: new mongoose_1.Schema({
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
            validator: (value) => value == null || (Number.isInteger(value) && value >= 1800 && value <= new Date().getFullYear() + 1),
            message: 'Year must be an integer between 1800 and next year',
        },
    },
    eventDate: {
        type: String,
        validate: { validator: (value) => value == null || (0, pickupEstimate_1.isValidDateOnly)(value), message: 'Invalid event date' },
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
        validate: { validator: (value) => value == null || (0, pickupEstimate_1.isValidDateOnly)(value), message: 'Invalid estimated pickup date' },
    },
    pickupEstimate: {
        type: new mongoose_1.Schema({ start: String, end: String, basisDate: String, basis: { type: String, enum: ['project', 'purchase'] } }, { _id: false }),
        default: undefined,
    },
    pickupStatus: { type: Boolean, default: false }, // picked up or not
    reviewed: { type: Boolean, default: false }, // reviewed checkbox
    interested: { type: Boolean, default: false }, // interested checkbox
    stock: { type: Number, required: false, min: 0 }, // how many in stock
    user: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true }, // owner
}, { timestamps: true });
// Compound index for unique name per user
ProductSchema.index({ name: 1, user: 1 }, { unique: true });
ProductSchema.index({ user: 1, createdAt: -1 });
ProductSchema.index({ user: 1, bought: 1, createdAt: -1 });
ProductSchema.index({ user: 1, stock: 1 });
ProductSchema.index({ user: 1, liked: 1 });
ProductSchema.index({ user: 1, mergedProductIds: 1 });
ProductSchema.index({ name: 'text', description: 'text', grapeType: 'text', tags: 'text' });
exports.default = mongoose_1.default.model('Product', ProductSchema);

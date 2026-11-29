import express from 'express';
import { Types } from 'mongoose';
import Product from '../models/Product';
import StoredProductImage from '../models/StoredProductImage';
import { AuthRequest } from '../middleware/auth';
import { estimatePickup } from '../utils/pickupEstimate';
import { decodeProductImage, getThumbnail, imageDigest } from '../utils/productImages';
import { productYear } from '../utils/mergeProducts';
import { resolveProductWineIdentity } from '../utils/wineIdentities';
import WineIdentity from '../models/WineIdentity';

const escapeSearch = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const withWineVintage = (product: any) => {
  const year = product?.wineIdentityId && product.vintageYear === undefined ? productYear(product) : product?.vintageYear;
  return product && year !== undefined ? { ...product, vintageYear: year } : product;
};
async function decorateWineRecords(products: any[], owner: string | undefined) {
  const ids = [...new Set(products.map(product => product.wineIdentityId).filter(Boolean))];
  if (!ids.length) return products.map(withWineVintage);
  const profiles = await WineIdentity.find({ user: owner, _id: { $in: ids } }).select('name aliases wineType').lean();
  const byId = new Map(profiles.map(profile => [String(profile._id), profile]));
  return products.map(product => {
    const profile = byId.get(product.wineIdentityId);
    return withWineVintage(profile ? { ...product, wineIdentityName: profile.name, wineIdentityAliases: profile.aliases, type: product.type || 'Wine', wineType: product.wineType || profile.wineType } : product);
  });
}

const safePicture = { $cond: [{ $eq: [{ $type: '$picture' }, 'string'] }, '$picture', ''] };
const pictureLength = { $strLenCP: safePicture };
const pictureSignature = { $concat: [
  { $toString: pictureLength }, ':',
  { $substrCP: [safePicture, { $max: [0, { $subtract: [pictureLength, 64] }] }, 64] },
] };
export const compactStages: any[] = [
  { $set: {
    hasPicture: { $or: [{ $ne: [{ $ifNull: ['$projectImageId', ''] }, ''] }, { $eq: ['$hasStoredPicture', true] }, { $ne: [safePicture, ''] }] },
    pictureSignature: { $cond: [{ $eq: ['$hasStoredPicture', true] }, '$storedPictureSignature', pictureSignature] },
    liked: { $ifNull: ['$liked', false] },
    bought: { $ifNull: ['$bought', false] },
    kosher: { $ifNull: ['$kosher', false] },
    pickupStatus: { $ifNull: ['$pickupStatus', false] },
    reviewed: { $ifNull: ['$reviewed', false] },
    interested: { $ifNull: ['$interested', false] },
  } },
  { $project: { picture: 0 } },
];

async function getCompactProduct(id: string, userId: string | undefined) {
  const [product] = await Product.aggregate([
    { $match: { _id: new Types.ObjectId(id), user: new Types.ObjectId(userId) } },
    ...compactStages,
  ]);
  return product ? (await decorateWineRecords([product], userId))[0] : product;
}

export const getProduct: express.RequestHandler = async (req: AuthRequest, res, next) => {
  if (!Types.ObjectId.isValid(String(req.params.id))) { res.status(400).json({ message: 'Invalid product id' }); return; }
  try {
    let product = await getCompactProduct(String(req.params.id), req.userId);
    if (!product) {
      const canonical = await Product.findOne({ user: req.userId, mergedProductIds: String(req.params.id) }).select('_id').lean();
      if (canonical) product = await getCompactProduct(String(canonical._id), req.userId);
    }
    if (!product) { res.status(404).json({ message: 'Product not found' }); return; }
    res.json(product);
  } catch (error) { next(error); }
};

export const getProductFamily: express.RequestHandler = async (req: AuthRequest, res, next) => {
  if (!Types.ObjectId.isValid(String(req.params.id))) { res.status(400).json({ message: 'Invalid product id' }); return; }
  try {
    const product = await Product.findOne({ _id: req.params.id, user: req.userId }).select('wineIdentityId').lean();
    if (!product) { res.status(404).json({ message: 'Product not found' }); return; }
    const rows = await Product.aggregate([
      { $match: { user: new Types.ObjectId(req.userId), ...(product.wineIdentityId ? { wineIdentityId: product.wineIdentityId } : { _id: product._id }) } },
      { $sort: { vintageYear: -1, dateOfPurchase: -1, _id: 1 } }, { $limit: 20001 }, ...compactStages,
    ]);
    if (rows.length > 20000) { res.status(413).json({ message: 'Too many records' }); return; }
    res.json({ products: await decorateWineRecords(rows, req.userId) });
  } catch (error) { next(error); }
};

export const addProduct: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const {
      name, description, price, liked, bought, type, country, wineType, grapeType, vintageYear, eventDate, eventCompleted,
      kosher, alcoholPercent, url, tags, picture, pickupRange, pickupStatus, estimatedPickupDate, nonAlcoholic,
      reviewed, interested, quantityBought, stock, dateOfPurchase, importMetadata
    } = req.body;

    const newProduct = new Product({
      name, description, price, liked, bought, type: nonAlcoholic === true ? 'Other' : type, country, wineType, grapeType, vintageYear, eventDate, eventCompleted,
      kosher, alcoholPercent, url, tags, picture, pickupRange, pickupStatus, estimatedPickupDate, nonAlcoholic,
      reviewed, interested, quantityBought, stock, dateOfPurchase, importMetadata,
      pickupEstimate: estimatePickup(req.body),
      user: req.userId
    });

    await newProduct.validate();
    newProduct.wineIdentityId = await resolveProductWineIdentity(req.userId, newProduct);
    const aliasYear = productYear(newProduct);
    const alias = await Product.findOne({ user: req.userId, aliases: newProduct.name, ...(aliasYear == null ? {} : { vintageYear: aliasYear }) }).select('_id').lean();
    if (alias) { res.status(409).json({ message: 'Product already exists under another name.', id: alias._id }); return; }
    await newProduct.save();
    const result = req.query.compact === 'true'
      ? await getCompactProduct(String(newProduct._id), req.userId)
      : newProduct;
    res.status(201).json(result);
  } catch (error: any) {
    if (error.name === 'ValidationError') {
      res.status(400).json({ message: 'Invalid product data', fields: Object.keys(error.errors) });
      return;
    }
    if (error.code === 11000) {
      res.status(409).json({ message: 'Conflict: Product with this name already exists.', field: 'name' });
    } else {
      next(error);
    }
  }
};

export const getProducts: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const { search, type, country, wineType, fav, purchased, tags, sortBy, order = 'asc', limit, year, reviewed, interested, compact } = req.query;

    const query: any = { user: req.userId };

    if (search && typeof search === 'string') {
      const regex = new RegExp(escapeSearch(search), 'i');
      query.$or = [
        { name: regex },
        { aliases: regex },
        { description: regex },
        { grapeType: regex },
        { tags: regex },
      ];
    }

    if (type) query.type = type;
    if (country) query.country = country;
    if (wineType) { query.wineType = wineType; query.$and = [{ type: 'Wine' }]; }
    if ((type && type !== 'Other') || (country && type !== 'Other') || wineType) query.nonAlcoholic = { $ne: true };
    if (tags) query.tags = { $in: [tags] };
    if (fav !== undefined) query.liked = fav === 'true';
    if (purchased !== undefined) query.bought = purchased === 'true';
    if (reviewed !== undefined) query.reviewed = reviewed === 'true';
    if (interested !== undefined) query.interested = interested === 'true';

    const totalCount = await Product.countDocuments({ user: req.userId });
    const countryOptions = await Product.aggregate([
      { $match: { user: new Types.ObjectId(req.userId), country: { $type: 'string', $ne: '' } } },
      { $group: { _id: { country: '$country', type: { $ifNull: ['$type', ''] }, nonAlcoholic: { $eq: ['$nonAlcoholic', true] } } } },
      { $project: { _id: 0, country: '$_id.country', type: '$_id.type', nonAlcoholic: '$_id.nonAlcoholic' } },
    ]);

    // Build aggregation pipeline for stats
    // Aggregation pipelines do not cast JWT string IDs to ObjectIds.
    const userObjectId = new Types.ObjectId(req.userId);
    let statsMatch: any = { user: userObjectId, bought: true };

    // Add year filter if specified
    if (year && typeof year === 'string') {
      const yearNum = parseInt(year, 10);
      statsMatch.dateOfPurchase = {
        $gte: new Date(yearNum, 0, 1),
        $lt: new Date(yearNum + 1, 0, 1)
      };
    }

    const [stats, totalLiked, inventoryStats] = await Promise.all([Product.aggregate([
      { $match: statsMatch },
      {
        $group: {
          _id: null,
          totalSpent: { $sum: { $ifNull: ["$price", 0] } },
          totalItems: { $sum: { $ifNull: ["$quantityBought", 1] } }
        }
      }
    ]), Product.countDocuments({
      user: req.userId,
      liked: true,
      ...(statsMatch.dateOfPurchase ? { dateOfPurchase: statsMatch.dateOfPurchase } : {}),
    }), Product.aggregate([
      // Inventory is the recorded stock across the whole collection, independent
      // of purchase status and the current catalog filters.
      { $match: { user: userObjectId } },
      {
        $group: {
          _id: null,
          totalStock: { $sum: { $cond: [{ $isNumber: '$stock' }, '$stock', 0] } },
          stockItems: { $sum: { $cond: [{ $isNumber: '$stock' }, 1, 0] } },
          totalReviewed: { $sum: { $cond: [{ $eq: ['$reviewed', true] }, 1, 0] } },
          inStockCount: { $sum: { $cond: [{ $and: [{ $isNumber: '$stock' }, { $gt: ['$stock', 0] }] }, 1, 0] } },
        },
      },
    ])]);

    const { totalSpent = 0, totalItems = 0 } = stats[0] || {};
    const { totalStock = 0, stockItems = 0, inStockCount = 0, totalReviewed = 0 } = inventoryStats[0] || {};

    // Get yearly spending breakdown
    const yearlyStats = await Product.aggregate([
      { $match: { user: userObjectId, bought: true, dateOfPurchase: { $exists: true } } },
      {
        $group: {
          _id: { $year: "$dateOfPurchase" },
          spent: { $sum: { $ifNull: ["$price", 0] } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: -1 } }
    ]);

    if (limit && parseInt(limit as string, 10) === 0) {
      res.status(200).json({ products: [], totalCount, totalSpent, totalLiked, totalItems, totalStock, stockItems, inStockCount, totalReviewed, countryOptions, yearlyStats });
      return;
    }

    let sortOptions: any = {};
    if (typeof sortBy === 'string') {
      sortOptions[sortBy] = order === 'desc' ? -1 : 1;
    } else {
      sortOptions = { createdAt: -1 };
    }

    let products: any[];
    if (compact === 'true') {
      products = await Product.aggregate([
        { $match: { ...query, user: userObjectId } },
        { $sort: sortOptions },
        ...compactStages,
      ]);
    } else {
      products = await Product.aggregate([
        { $match: { ...query, user: userObjectId } },
        { $sort: sortOptions },
        { $lookup: {
          from: 'productImages',
          let: { id: '$_id', owner: '$user', stored: '$hasStoredPicture' },
          pipeline: [{ $match: { $expr: { $and: [
            { $eq: ['$$stored', true] }, { $eq: ['$_id', '$$id'] }, { $eq: ['$user', '$$owner'] },
          ] } } }],
          as: 'storedImages',
        } },
        { $set: { picture: { $ifNull: ['$picture', { $arrayElemAt: ['$storedImages.picture', 0] }] } } },
        { $project: { storedImages: 0 } },
      ]);
    }

    // Older records may contain an estimate based on the project date. Recalculate
    // for display without rewriting the stored history or any manually entered date.
    const productsWithEstimates = (await decorateWineRecords(products, req.userId)).map(product => {
      const result = typeof product.toObject === 'function' ? product.toObject() : product;
      const estimate = estimatePickup(result);
      if (estimate) result.pickupEstimate = estimate;
      else delete result.pickupEstimate;
      return result;
    });

    res.json({ products: productsWithEstimates, totalCount, totalSpent, totalLiked, totalItems, totalStock, stockItems, inStockCount, totalReviewed, countryOptions, yearlyStats });
  } catch (error) {
    next(error);
  }
};

export const getProductImage: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) {
      res.status(404).json({ message: 'Image not found' });
      return;
    }
    const product = await Product.findOne({ _id: req.params.id, user: req.userId }).select('picture updatedAt hasStoredPicture projectImageId').lean();
    const stored = product?.hasStoredPicture && !product.picture
      ? await StoredProductImage.findOne({ _id: product._id, user: req.userId }).select('picture').lean()
      : null;
    const picture = product?.picture || stored?.picture;
    if (!picture && product?.projectImageId) {
      res.redirect(`../../projects/images/${product.projectImageId}`);
      return;
    }
    const image = picture && decodeProductImage(picture);
    if (!image) {
      res.status(404).json({ message: 'Image not found' });
      return;
    }
    const digest = imageDigest(image.data);
    const isThumbnail = req.query.size !== 'full';
    const tag = `"${digest}-${isThumbnail ? 'thumb-v1' : 'full'}"`;
    res.vary('Authorization');
    const version = typeof req.query.v === 'string' ? req.query.v : '';
    const currentVersion = product?.updatedAt instanceof Date ? product.updatedAt.toISOString() : '';
    res.set('Cache-Control', version && version === currentVersion ? 'private, max-age=86400, immutable' : 'private, no-cache');
    res.set('ETag', tag);
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.headers['if-none-match'] === tag) {
      res.status(304).end();
      return;
    }
    let data = image.data;
    let mime = image.mime;
    if (isThumbnail) {
      const controller = new AbortController();
      res.once('close', () => { if (!res.writableEnded) controller.abort(); });
      try {
        data = await getThumbnail(image.data, digest, controller.signal);
        mime = 'image/webp';
      } catch {
        if (controller.signal.aborted) return;
        // Preserve access to the original if a format cannot be thumbnailed.
      }
      if (controller.signal.aborted) return;
    }
    if (mime === 'image/svg+xml') res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.type(mime).send(data);
  } catch (error) {
    next(error);
  }
};

export const getSuggestions: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const query = req.query.q;
    if (!query || typeof query !== 'string') {
      res.json([]);
      return;
    }

    const regex = new RegExp(escapeSearch(query), 'i');
    const userFilter = { user: req.userId };

    const nameSuggestions = await Product.find({ ...userFilter, name: regex }).limit(5).distinct('name');
    const grapeSuggestions = await Product.find({ ...userFilter, grapeType: regex }).limit(5).distinct('grapeType');
    const tagSuggestions = await Product.find({ ...userFilter, tags: regex }).limit(5).distinct('tags');

    const allSuggestions = [...nameSuggestions, ...grapeSuggestions, ...tagSuggestions];
    const combined = [...new Set(allSuggestions)];

    res.json(combined.slice(0, 10));
  } catch (error) {
    next(error);
  }
};

export const getGrapeTypes: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const grapeTypes = await Product.distinct('grapeType', { user: req.userId });
    // Flatten and deduplicate since grapeType is an array
    const uniqueGrapes = [...new Set(grapeTypes.flat())].filter(Boolean).sort();
    res.json(uniqueGrapes);
  } catch (error) {
    next(error);
  }
};

export const updateProduct: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    const editable = ['name', 'description', 'price', 'liked', 'bought', 'type', 'country', 'wineType', 'grapeType',
      'vintageYear', 'eventDate', 'eventCompleted', 'kosher', 'alcoholPercent', 'url', 'tags', 'picture',
      'pickupRange', 'pickupStatus', 'estimatedPickupDate', 'reviewed', 'interested', 'quantityBought',
      'stock', 'dateOfPurchase', 'importMetadata', 'nonAlcoholic',
      'importMetadata.orderStatus', 'importMetadata.orderStatusUpdatedAt', 'importMetadata.orderStatusSource'];
    const updateData: any = Object.fromEntries(editable.filter(field => Object.prototype.hasOwnProperty.call(req.body, field)).map(field => [field, req.body[field]]));
    if (updateData.nonAlcoholic === true) updateData.type = 'Other';
    else if (updateData.type && updateData.type !== 'Other') updateData.nonAlcoholic = false;
    const replacesPicture = Object.prototype.hasOwnProperty.call(updateData, 'picture') && updateData.picture !== undefined;
    if (replacesPicture) {
      updateData.projectImageId = null;
      updateData.hasStoredPicture = false;
      updateData.storedPictureSignature = '';
    }

    // Remove undefined values
    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined) {
        delete updateData[key];
      }
    });

    const existing = await Product.findOne({ _id: id, user: req.userId }).select('-picture').lean();
    if (!existing) {
      res.status(404).json({ message: 'Product not found' });
      return;
    }
    const pickupEstimate = estimatePickup({ ...existing, ...updateData });
    if (['name', 'type', 'wineType', 'nonAlcoholic'].some(field => Object.prototype.hasOwnProperty.call(updateData, field) && updateData[field] !== (existing as any)[field])) {
      const wineIdentityId = await resolveProductWineIdentity(req.userId, { ...existing, ...updateData });
      if (wineIdentityId || existing.wineIdentityId) updateData.wineIdentityId = wineIdentityId || null;
    }
    if (pickupEstimate) updateData.pickupEstimate = pickupEstimate;
    else if (existing.pickupEstimate) updateData.pickupEstimate = null;

    const updateQuery = Product.findOneAndUpdate(
      { _id: id, user: req.userId },
      updateData,
      { new: true, runValidators: true }
    );
    if (req.query.compact === 'true') updateQuery.select('-picture');
    const updatedProduct = await updateQuery;

    if (!updatedProduct) {
      res.status(404).json({ message: 'Product not found' });
      return;
    }

    if (replacesPicture) await StoredProductImage.deleteOne({ _id: id, user: req.userId });
    if (req.query.compact !== 'true' && updatedProduct.hasStoredPicture) {
      const stored = await StoredProductImage.findOne({ _id: id, user: req.userId }).select('picture').lean();
      if (stored) updatedProduct.picture = stored.picture;
    }
    const result = req.query.compact === 'true' ? await getCompactProduct(id, req.userId) : updatedProduct;
    res.json(result);
  } catch (error: any) {
    if (error.name === 'ValidationError') {
      res.status(400).json({ message: 'Invalid product data', fields: Object.keys(error.errors) });
      return;
    }
    if (error.code === 11000) {
      res.status(409).json({ message: 'Conflict: Product with this name already exists.', field: 'name' });
    } else {
      next(error);
    }
  }
};

export const deleteProduct: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;

    const deletedProduct = await Product.findOneAndDelete({ _id: id, user: req.userId });

    if (!deletedProduct) {
      res.status(404).json({ message: 'Product not found' });
      return;
    }

    await StoredProductImage.deleteOne({ _id: id, user: req.userId });
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    next(error);
  }
};

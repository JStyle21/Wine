import { Types } from 'mongoose';
import { RequestHandler } from 'express';
import Product from '../models/Product';
import { AuthRequest } from '../middleware/auth';
import { compareOffers, fetchProject, projectSlug, ComparedProduct } from '../utils/projectComparison';
import ProjectOfferImage from '../models/ProjectOfferImage';
import { projectImageId, downloadProjectImage } from '../utils/projectOfferImages';
import { decodeProductImage, getThumbnail, imageDigest } from '../utils/productImages';
import WineIdentity from '../models/WineIdentity';
import { WineProfile, resolveProductWineIdentity } from '../utils/wineIdentities';

const requests = new Map<string, number>();
export const compareProject: RequestHandler = async (req: AuthRequest, res) => {
  let slug: string;
  try { slug = projectSlug(req.body?.url); } catch { res.status(400).json({ code: 'invalid_url' }); return; }
  const owner = req.userId!;
  const now = Date.now();

  if (requests.has(owner)) { res.status(429).json({ code: 'busy' }); return; }
  requests.set(owner, now);
  try {
    const project = await fetchProject(slug);
    const products = await Product.find({ user: owner }).select('name aliases wineIdentityId description vintageYear liked interested bought reviewed stock pickupStatus type wineType grapeType nonAlcoholic importMetadata.id importMetadata.notes').limit(20001).lean();
    const identities = await WineIdentity.find({ user: owner }).limit(20001).lean();
    if (identities.length > 20000) { res.status(413).json({ code: 'catalog_too_large' }); return; }
    if (products.length > 20000) { res.status(413).json({ code: 'catalog_too_large' }); return; }
    const images = new Map(project.offers.filter(offer => offer.imageUrl).map(offer => [projectImageId(owner, offer.imageUrl!), offer.imageUrl!]));
    if (images.size) await ProjectOfferImage.bulkWrite([...images].map(([id, sourceUrl]) => ({ updateOne: {
      filter: { _id: id, user: new Types.ObjectId(owner) }, update: { $setOnInsert: { sourceUrl, user: new Types.ObjectId(owner) } }, upsert: true,
    } })));
    const items = compareOffers(project.offers, products as unknown as ComparedProduct[], identities as unknown as WineProfile[]).map(({ imageUrl, ...item }) => ({ ...item, imageId: imageUrl ? projectImageId(owner, imageUrl) : undefined }));
    let addedCount = 0;
    const savedItems = [];
    for (const item of items) {
      if (item.kind !== 'new') { savedItems.push(item); continue; }
      const sourceId = `project-scan:${item.id}`;
      const newRecord = { user: owner, name: item.name, description: item.description, type: item.type,
        wineType: item.wineType, vintageYear: item.vintageYear, grapeType: item.grapeType,
        nonAlcoholic: item.nonAlcoholic, projectImageId: item.imageId, url: project.url,
        importMetadata: { id: sourceId }, createdAt: new Date(), updatedAt: new Date() };
      const wineIdentityId = await resolveProductWineIdentity(owner, newRecord);
      const result = await Product.updateOne({ user: owner, name: item.name }, {
        $setOnInsert: { ...newRecord, wineIdentityId }
      }, { upsert: true, runValidators: true, timestamps: false });
      const saved = await Product.findOne({ user: owner, name: item.name }).select('_id liked interested reviewed bought stock wineIdentityId name type wineType vintageYear').lean();
      if (!saved) throw new Error('catalog_save_failed');
      addedCount += result.upsertedCount;
      savedItems.push({ ...item, kind: result.upsertedCount ? 'new' : 'exact', catalogId: saved._id,
        liked: saved.liked, interested: saved.interested, matches: [{ product: saved, exact: true, reason: 'source', score: 1 }], matchCount: 1 });
    }
    res.json({ addedCount, name: project.name, url: project.url, comparedAt: new Date().toISOString(), items: savedItems });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    res.status(code === 'not_found' ? 404 : 502).json({ code: ['not_found', 'invalid_project', 'project_too_large'].includes(code) ? code : 'source_unavailable' });
  } finally { if (requests.get(owner) === now) requests.delete(owner); }
};

const downloads = new Map<string, Promise<string>>();
export const getProjectOfferImage: RequestHandler = async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  if (!/^[a-f0-9]{64}$/.test(id)) { res.sendStatus(400); return; }
  try {
    const stored = await ProjectOfferImage.findOne({ _id: id, user: req.userId }).lean();
    if (!stored) { res.sendStatus(404); return; }
    let picture = stored.picture;
    if (!picture) {
      let pending = downloads.get(id);
      if (!pending) {
        if (downloads.size >= 32) { res.sendStatus(503); return; }
        pending = downloadProjectImage(stored.sourceUrl).then(async value => {
          await ProjectOfferImage.updateOne({ _id: id, user: req.userId }, { $set: { picture: value } });
          return value;
        }).finally(() => downloads.delete(id));
        downloads.set(id, pending);
      }
      picture = await pending;
    }
    const decoded = decodeProductImage(picture);
    if (!decoded) { res.sendStatus(404); return; }
    const thumbnail = await getThumbnail(decoded.data, imageDigest(decoded.data));
    res.set('Cache-Control', 'private, max-age=86400').type('image/webp').send(thumbnail);
  } catch { if (!res.headersSent) res.sendStatus(502); }
};

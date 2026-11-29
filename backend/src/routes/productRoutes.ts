import { Router } from 'express';
import { addProduct, getProduct, getProductFamily, getProducts, getProductImage, getSuggestions, getGrapeTypes, updateProduct, deleteProduct } from '../controllers/productController';
import { auth } from '../middleware/auth';
import { compareProject, getProjectOfferImage } from '../controllers/projectController';

const router = Router();
router.post('/projects/compare', auth, compareProject);
router.get('/projects/images/:id', auth, getProjectOfferImage);

// All product routes require authentication
router.post('/products', auth, addProduct);
router.get('/products', auth, getProducts);
router.get('/products/suggestions', auth, getSuggestions);
router.get('/products/grape-types', auth, getGrapeTypes);
router.get('/products/:id/image', auth, getProductImage);
router.get('/products/:id/family', auth, getProductFamily);
router.get('/products/:id', auth, getProduct);
router.put('/products/:id', auth, updateProduct);
router.delete('/products/:id', auth, deleteProduct);

export default router;

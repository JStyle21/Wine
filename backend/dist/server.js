"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const mongoose_1 = __importDefault(require("mongoose"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const productRoutes_1 = __importDefault(require("./routes/productRoutes"));
const authRoutes_1 = __importDefault(require("./routes/authRoutes"));
const User_1 = __importDefault(require("./models/User"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5001;
const MONGO_URI = process.env.MONGO_URI;
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '10mb' })); // Increased limit for base64 image uploads
app.use(express_1.default.urlencoded({ limit: '10mb', extended: true }));
// Routes
app.get('/api/health', (_req, res) => {
    const connected = mongoose_1.default.connection.readyState === 1;
    res.status(connected ? 200 : 503).json({ status: connected ? 'ok' : 'unavailable' });
});
app.use('/api/auth', authRoutes_1.default);
app.use('/api', productRoutes_1.default);
// Seed admin user
const seedAdminUser = () => __awaiter(void 0, void 0, void 0, function* () {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const password = process.env.ADMIN_PASSWORD;
    if (!password) {
        console.log('Admin seed skipped: ADMIN_PASSWORD is not configured');
        return;
    }
    if (password.length < 10)
        throw new Error('ADMIN_PASSWORD must contain at least 10 characters');
    if (yield User_1.default.exists({ username }))
        return;
    yield new User_1.default({ username, password }).save();
    console.log('Initial admin user created');
});
// Connect to MongoDB
if (!MONGO_URI || !process.env.JWT_SECRET) {
    console.error('MONGO_URI and JWT_SECRET must be configured');
    process.exit(1);
}
mongoose_1.default.connect(MONGO_URI)
    .then(() => __awaiter(void 0, void 0, void 0, function* () {
    console.log('MongoDB connected successfully');
    yield seedAdminUser();
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}))
    .catch(err => {
    console.error('Backend startup failed:', err);
    process.exit(1);
});

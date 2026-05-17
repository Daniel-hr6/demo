require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// 1. Configuracion de Base de Datos
// Conectamos a MongoDB. Si no hay URI (ej. sin configurar), mostraremos un aviso.
if (process.env.MONGODB_URI) {
    mongoose.connect(process.env.MONGODB_URI)
        .then(() => console.log('Conectado a MongoDB Atlas'))
        .catch(err => console.error('Error conectando a MongoDB:', err));
} else {
    console.warn('⚠️ ATENCION: MONGODB_URI no está definido en .env. La base de datos no funcionará.');
}

// 2. Modelos de Base de Datos (Mongoose)
const ProductSchema = new mongoose.Schema({
    id: String,
    name: String,
    category: String,
    price: Number,
    description: String,
    image: String,
    stock: Number
}, { strict: false });
const Product = mongoose.model('Product', ProductSchema);

const CarouselSchema = new mongoose.Schema({
    id: String,
    image: String,
    title: String,
    link: String,
    order: Number
}, { strict: false });
const Carousel = mongoose.model('Carousel', CarouselSchema);

const ConfigSchema = new mongoose.Schema({
    id: { type: String, default: 'main' },
    password: { type: String, default: 'admin' },
    companyName: String,
    contactPhone: String,
    whatsappNumber: String,
    contactEmail: String,
    currencySymbol: String,
    facebookUrl: String,
    instagramUrl: String,
    tiktokUrl: String,
    footerText: String,
    brandColor: String,
    accentColor: String,
    headerLogo: String,
    footerLogo: String
}, { strict: false });
const Config = mongoose.model('Config', ConfigSchema);

// 3. Configuracion de Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'catalog-app-uploads',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif']
    },
});
const upload = multer({ storage: storage });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Servir archivos estáticos del frontend
app.use(express.static(__dirname));

// --- API Endpoints ---

// Funcion auxiliar para obtener config siempre
async function getConfig() {
    let conf = await Config.findOne({ id: 'main' });
    if (!conf) {
        conf = new Config({ id: 'main', password: 'admin' });
        await conf.save();
    }
    return conf;
}

// Middleware de autenticacion
const authenticate = async (req, res, next) => {
    try {
        const conf = await getConfig();
        const reqPwd = req.headers['x-admin-password'];
        if (reqPwd === conf.password) {
            next();
        } else {
            res.status(401).json({ error: 'Unauthorized' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Auth error' });
    }
};

// GET /api/config
app.get('/api/config', async (req, res) => {
    try {
        const conf = await getConfig();
        const confObj = conf.toObject();
        delete confObj.password;
        delete confObj._id;
        delete confObj.__v;
        res.json(confObj);
    } catch (err) {
        res.status(500).json({ error: 'Failed to read database' });
    }
});

// POST /api/check-password
app.post('/api/check-password', async (req, res) => {
    try {
        const conf = await getConfig();
        if (req.body.password === conf.password) {
            res.json({ success: true });
        } else {
            res.status(401).json({ error: 'Invalid password' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Failed to check password' });
    }
});

// POST /api/upload
app.post('/api/upload', authenticate, upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No image provided' });
    }
    // req.file.path contiene la URL de Cloudinary
    res.json({ url: req.file.path });
});

// PUT /api/config
app.put('/api/config', authenticate, async (req, res) => {
    try {
        const conf = await getConfig();
        Object.assign(conf, req.body);
        await conf.save();
        
        const confObj = conf.toObject();
        delete confObj.password;
        delete confObj._id;
        delete confObj.__v;
        res.json(confObj);
    } catch (err) {
        res.status(500).json({ error: 'Failed to update configuration' });
    }
});

// GET /api/products
app.get('/api/products', async (req, res) => {
    try {
        const products = await Product.find({}, { _id: 0, __v: 0 });
        res.json(products);
    } catch (err) {
        res.status(500).json({ error: 'Failed to read database' });
    }
});

// POST /api/products
app.post('/api/products', authenticate, async (req, res) => {
    try {
        const newProductData = req.body;
        if (!newProductData.id) {
            newProductData.id = 'p' + Date.now().toString();
        }
        const newProduct = new Product(newProductData);
        await newProduct.save();
        
        const prodObj = newProduct.toObject();
        delete prodObj._id;
        delete prodObj.__v;
        res.status(201).json(prodObj);
    } catch (err) {
        res.status(500).json({ error: 'Failed to add product' });
    }
});

// PUT /api/products/:id
app.put('/api/products/:id', authenticate, async (req, res) => {
    try {
        const product = await Product.findOneAndUpdate(
            { id: req.params.id }, 
            req.body, 
            { new: true }
        );
        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }
        
        const prodObj = product.toObject();
        delete prodObj._id;
        delete prodObj.__v;
        res.json(prodObj);
    } catch (err) {
        res.status(500).json({ error: 'Failed to update product' });
    }
});

// DELETE /api/products/:id
app.delete('/api/products/:id', authenticate, async (req, res) => {
    try {
        const result = await Product.findOneAndDelete({ id: req.params.id });
        if (!result) return res.status(404).json({ error: 'Product not found' });
        res.json({ message: 'Product deleted' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete product' });
    }
});

// --- CAROUSEL ENDPOINTS ---

// GET /api/carousel
app.get('/api/carousel', async (req, res) => {
    try {
        const slides = await Carousel.find({}, { _id: 0, __v: 0 });
        res.json(slides);
    } catch (err) {
        res.status(500).json({ error: 'Failed to read carousel' });
    }
});

// POST /api/carousel
app.post('/api/carousel', authenticate, async (req, res) => {
    try {
        const slideData = { ...req.body, id: 'slide' + Date.now() };
        const newSlide = new Carousel(slideData);
        await newSlide.save();
        
        const slideObj = newSlide.toObject();
        delete slideObj._id;
        delete slideObj.__v;
        res.status(201).json(slideObj);
    } catch (err) {
        res.status(500).json({ error: 'Failed to add slide' });
    }
});

// PUT /api/carousel/:id
app.put('/api/carousel/:id', authenticate, async (req, res) => {
    try {
        const slide = await Carousel.findOneAndUpdate(
            { id: req.params.id }, 
            req.body, 
            { new: true }
        );
        if (!slide) return res.status(404).json({ error: 'Slide not found' });
        
        const slideObj = slide.toObject();
        delete slideObj._id;
        delete slideObj.__v;
        res.json(slideObj);
    } catch (err) {
        res.status(500).json({ error: 'Failed to update slide' });
    }
});

// DELETE /api/carousel/:id
app.delete('/api/carousel/:id', authenticate, async (req, res) => {
    try {
        const result = await Carousel.findOneAndDelete({ id: req.params.id });
        if (!result) return res.status(404).json({ error: 'Slide not found' });
        res.json({ message: 'Slide deleted' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete slide' });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});

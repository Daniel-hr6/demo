require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs').promises;
const path = require('path');

const DB_FILE = path.join(__dirname, 'db.json');

// Copiamos los modelos
const Product = mongoose.model('Product', new mongoose.Schema({}, { strict: false }));
const Carousel = mongoose.model('Carousel', new mongoose.Schema({}, { strict: false }));
const Config = mongoose.model('Config', new mongoose.Schema({}, { strict: false }));

async function migrate() {
    if (!process.env.MONGODB_URI) {
        console.error('ERROR: MONGODB_URI no está definido en .env. Por favor, configúralo primero.');
        process.exit(1);
    }

    try {
        console.log('Conectando a MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Conectado a MongoDB.');

        console.log('Leyendo archivo db.json...');
        const data = await fs.readFile(DB_FILE, 'utf8');
        const db = JSON.parse(data);

        // Migrar Configuración
        if (db.config) {
            console.log('Migrando configuración...');
            await Config.deleteMany({}); // Limpiar configuración actual
            const configObj = { id: 'main', ...db.config };
            await Config.create(configObj);
        }

        // Migrar Productos
        if (db.products && db.products.length > 0) {
            console.log(`Migrando ${db.products.length} productos...`);
            await Product.deleteMany({});
            await Product.insertMany(db.products);
        }

        // Migrar Carrusel
        if (db.carousel && db.carousel.length > 0) {
            console.log(`Migrando ${db.carousel.length} elementos del carrusel...`);
            await Carousel.deleteMany({});
            await Carousel.insertMany(db.carousel);
        }

        console.log('¡Migración completada con éxito!');
        console.log('NOTA: Las imágenes que ya estaban subidas a la carpeta uploads/ deben subirse nuevamente desde el panel de administrador para que vayan a Cloudinary.');
        process.exit(0);
    } catch (err) {
        console.error('Error durante la migración:', err);
        process.exit(1);
    }
}

migrate();

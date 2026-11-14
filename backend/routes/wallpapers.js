// qr-digital-menu-system/backend/routes/wallpapers.js

const express = require('express');
const router = express.Router();
const Wallpaper = require('../models/Wallpaper');
const Store = require('../models/Store');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const cloudinary = require('cloudinary').v2;
const multer = require('multer');

const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB
        files: 1
    },
    fileFilter: (req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
            return cb(new Error('Only image files are allowed!'), false);
        }
        cb(null, true);
    }
});

// Helper for Cloudinary delete
const deleteFromCloudinary = async (url) => {
    try {
        if (!url || !url.includes('cloudinary.com')) return;
        const regex = /\/upload\/(?:v\d+\/)?([^\.]+)/;
        const match = url.match(regex);
        if (match && match[1]) {
            await cloudinary.uploader.destroy(match[1]);
        }
    } catch (err) {
        console.error('Cloudinary delete error:', err);
    }
};

// @desc    Get all wallpapers
// @route   GET /api/wallpapers
// @access  Private (Admin & Superadmin)
router.get('/', protect, authorizeRoles('admin', 'superadmin'), async (req, res) => {
    try {
        const wallpapers = await Wallpaper.getAllWithUploader();
        res.json({
            success: true,
            wallpapers: wallpapers,
            total: wallpapers.length
        });
    } catch (error) {
        console.error('Error fetching wallpapers:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @desc    Get wallpaper count
// @route   GET /api/wallpapers/count/my-wallpapers
// @access  Private (Superadmin)
router.get('/count/my-wallpapers', protect, authorizeRoles('superadmin'), async (req, res) => {
    try {
        const count = await Wallpaper.countDocuments();
        const maxLimit = 30;
        res.json({
            success: true,
            count,
            maxLimit
        });
    } catch (error) {
        console.error('Error getting wallpaper count:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @desc    Upload new wallpaper
// @route   POST /api/wallpapers
// @access  Private (Superadmin)
router.post('/', protect, authorizeRoles('superadmin'), upload.single('wallpaper'), async (req, res) => {
    try {
        const { name } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ success: false, message: 'Wallpaper name is required' });
        }

        if (!req.file) {
            return res.status(400).json({ success: false, message: 'Wallpaper image is required' });
        }

        // Upload to Cloudinary using buffer stream
        const uploadResult = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: 'menu_wallpapers',
                    transformation: [{ quality: 'auto', fetch_format: 'auto' }]
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            );
            stream.end(req.file.buffer);
        });

        const wallpaper = await Wallpaper.create({
            name: name.trim(),
            imageUrl: uploadResult.secure_url,
            uploadedBy: req.user._id
        });

        await wallpaper.populate('uploadedBy', 'name email role');

        res.status(201).json({
            success: true,
            message: 'Wallpaper uploaded successfully',
            wallpaper
        });
    } catch (error) {
        console.error('Error uploading wallpaper:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// @desc    Delete wallpaper
// @route   DELETE /api/wallpapers/:id
// @access  Private (Superadmin)
router.delete('/:id', protect, authorizeRoles('superadmin'), async (req, res) => {
    try {
        const wallpaper = await Wallpaper.findById(req.params.id);
        if (!wallpaper) {
            return res.status(404).json({ success: false, message: 'Wallpaper not found' });
        }

        // Remove from Cloudinary
        await deleteFromCloudinary(wallpaper.imageUrl);

        // Remove from any store using this wallpaper
        await Store.updateMany(
            { wallpaperUrl: wallpaper.imageUrl },
            { $set: { wallpaperUrl: '' } }
        );

        await wallpaper.deleteOne();

        res.json({
            success: true,
            message: 'Wallpaper deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting wallpaper:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;

// qr-digital-menu-system/backend/routes/stores.js

const express = require('express');
const router = express.Router();
const Store = require('../models/Store');
const Wallpaper = require('../models/Wallpaper');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const slugify = require('slugify');

// Set up Multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed!'), false);
        }
    }
});

// @desc    Get store details for the authenticated admin
// @route   GET /api/stores/my-store
// @access  Private (Admin only)
router.get('/my-store', protect, authorizeRoles('admin', 'superadmin'), async (req, res) => {
    try {
        const store = await Store.findOne({ admin: req.user._id });
        if (!store) {
            return res.status(404).json({ message: 'Store not found for this admin.' });
        }
        res.json(store);
    } catch (error) {
        console.error('Error fetching admin store:', error);
        res.status(500).json({ message: error.message });
    }
});

// @desc    Update store details and logo/banner for the authenticated admin
// @route   PUT /api/stores/my-store
// @access  Private (Admin only)
router.put('/my-store', protect, authorizeRoles('admin', 'superadmin'), upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'banner', maxCount: 3 }]), async (req, res) => {
    try {
        let store = await Store.findOne({ admin: req.user._id });

        if (!store) {
            return res.status(404).json({ message: 'Store not found.' });
        }

        // Destructure all fields, including telegramLinks
        const { name, address, phone, description, facebookUrl, telegramLinks, tiktokUrl, websiteUrl } = req.body;

        // Update basic fields
        store.name = name !== undefined ? name : store.name;
        store.address = address !== undefined ? address : store.address;
        store.phone = phone !== undefined ? phone : store.phone;
        store.description = description !== undefined ? description : store.description;
        store.facebookUrl = facebookUrl !== undefined ? facebookUrl : store.facebookUrl;
        store.tiktokUrl = tiktokUrl !== undefined ? tiktokUrl : store.tiktokUrl;
        store.websiteUrl = websiteUrl !== undefined ? websiteUrl : store.websiteUrl;

        // UPDATE: Handle telegramLinks (parse JSON array)
        if (telegramLinks !== undefined) {
            try {
                // Parse the telegramLinks if it's a JSON string
                const parsedTelegramLinks = typeof telegramLinks === 'string' 
                    ? JSON.parse(telegramLinks) 
                    : telegramLinks;
                
                // Validate the structure
                if (Array.isArray(parsedTelegramLinks)) {
                    // Basic validation - only include links with both name and URL
                    const validLinks = parsedTelegramLinks
                        .filter(link => 
                            link && 
                            typeof link.name === 'string' && 
                            link.name.trim() !== '' &&
                            typeof link.url === 'string' && 
                            link.url.trim() !== ''
                        )
                        .map(link => ({
                            name: link.name.trim(),
                            url: link.url.trim()
                        }))
                        .slice(0, 5); // Limit to 5 links
                    
                    store.telegramLinks = validLinks;
                } else {
                    // If not an array, set empty array
                    store.telegramLinks = [];
                }
            } catch (parseError) {
                console.error('Error parsing telegramLinks:', parseError);
                // If parsing fails, keep existing links
            }
        }

        // Handle logo upload or removal
        if (req.files && req.files.logo && req.files.logo[0]) {
            console.log('New logo file detected. Uploading...');
            if (store.logo) {
                const publicId = store.logo.split('/').pop().split('.')[0];
                await cloudinary.uploader.destroy(publicId);
                console.log('Old logo deleted from Cloudinary.');
            }
            const uploadRes = await cloudinary.uploader.upload(
                `data:${req.files.logo[0].mimetype};base64,${req.files.logo[0].buffer.toString('base64')}`,
                {
                folder: 'ysgstore/logos',
                resource_type: 'image',
                quality: 'auto:good',
                fetch_format: 'auto',
                transformation: [
                    {
                        width: 400,
                        crop: 'limit',
                        quality: 'auto:good'
                    }
                ]
            }
            );
            const optimizedLogo = uploadRes.secure_url.includes('/upload/')
                ? uploadRes.secure_url.replace(/\/upload\/(?:[^\/]*\/)?/, '/upload/f_auto,q_auto,w_400/')
                : uploadRes.secure_url;
            store.logo = optimizedLogo;
            console.log('New logo uploaded (400px optimized):', store.logo);
        } else if (req.body.removeLogo === 'true') {
            console.log('Remove logo flag detected. Removing...');
            if (store.logo) {
                const publicId = store.logo.split('/').pop().split('.')[0];
                await cloudinary.uploader.destroy(publicId);
                console.log('Existing logo deleted from Cloudinary.');
            }
            store.logo = '';
            console.log('Logo field set to empty.');
        }

        // Handle banner upload, keeping existing, or removal
        let keptBanners = [];
        if (req.body.keptBanners) {
            try {
                keptBanners = typeof req.body.keptBanners === 'string' 
                    ? JSON.parse(req.body.keptBanners) 
                    : req.body.keptBanners;
                if (!Array.isArray(keptBanners)) keptBanners = [keptBanners];
            } catch (e) {
                keptBanners = Array.isArray(req.body.keptBanners) ? req.body.keptBanners : [req.body.keptBanners];
            }
        } else if (req.body.removeBanner !== 'true') {
            keptBanners = store.banner || [];
        }

        // Ensure only valid URLs belonging to store are kept
        if (store.banner && Array.isArray(store.banner)) {
            keptBanners = keptBanners.filter(url => store.banner.includes(url));
        } else {
            keptBanners = [];
        }

        // Delete any banners from Cloudinary that are being removed
        if (store.banner && store.banner.length > 0) {
            const bannersToDelete = (req.body.removeBanner === 'true')
                ? store.banner
                : store.banner.filter(url => !keptBanners.includes(url));

            if (bannersToDelete.length > 0) {
                console.log(`Deleting ${bannersToDelete.length} removed banners from Cloudinary.`);
                for (const bannerUrl of bannersToDelete) {
                    try {
                        const publicId = bannerUrl.split('/').pop().split('.')[0];
                        await cloudinary.uploader.destroy(`ysgstore/banners/${publicId}`);
                    } catch (deleteError) {
                        try {
                            const publicId = bannerUrl.split('/').pop().split('.')[0];
                            await cloudinary.uploader.destroy(publicId);
                        } catch (err2) {
                            console.warn(`Failed to delete banner ${bannerUrl}:`, err2.message);
                        }
                    }
                }
            }
        }

        if (req.body.removeBanner === 'true') {
            store.banner = [];
            console.log('Banner field set to empty array.');
        } else {
            const newBannerUrls = [];
            if (req.files && req.files.banner && req.files.banner.length > 0) {
                const maxSlots = Math.max(0, 3 - keptBanners.length);
                const bannerFiles = req.files.banner.slice(0, maxSlots);
                console.log(`Uploading ${bannerFiles.length} new banners (keeping ${keptBanners.length} existing)...`);

                for (const file of bannerFiles) {
                    try {
                        const uploadRes = await cloudinary.uploader.upload(
                            `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
                            {
                                folder: 'ysgstore/banners',
                                resource_type: 'image',
                                transformation: [
                                    {
                                        width: 600,
                                        crop: 'limit',
                                        quality: 'auto:good',
                                        fetch_format: 'auto'
                                    }
                                ]
                            }
                        );
                        const optimizedUrl = uploadRes.secure_url.includes('/upload/')
                            ? uploadRes.secure_url.replace('/upload/', '/upload/f_auto,q_auto,w_800/')
                            : uploadRes.secure_url;
                        newBannerUrls.push(optimizedUrl);
                        console.log('Uploaded and optimized new banner (f_auto, q_auto, w_800):', optimizedUrl);
                    } catch (uploadError) {
                        console.error(`Failed to upload banner file: ${file.originalname}:`, uploadError.message);
                    }
                }
            }

            store.banner = [...keptBanners, ...newBannerUrls].slice(0, 3);
            console.log(`Total banners now assigned to store: ${store.banner.length}`);
        }

        const updatedStore = await store.save();
        res.json(updatedStore);

    } catch (error) {
        console.error('Error updating store:', error);
        res.status(500).json({ message: error.message });
    }
});

// @desc    Get store by slug (public endpoint)
// @route   GET /api/stores/public/slug/:slug
// @access  Public
router.get('/public/slug/:slug', async (req, res) => {
    try {
        const store = await Store.findOne({ 
            slug: req.params.slug,
            isActive: true 
        }).populate('admin', 'name email').select('-publicUrlId').lean(); // Lean for ultra-fast response

        if (!store) {
            return res.status(404).json({ message: 'Store not found.' });
        }

        // Ensure logo has 400px optimization
        let optimizedLogo = store.logo;
        if (optimizedLogo && optimizedLogo.includes('res.cloudinary.com') && optimizedLogo.includes('/upload/') && !optimizedLogo.includes('w_400')) {
            optimizedLogo = optimizedLogo.replace(/\/upload\/(?:(?:[a-z]_[a-zA-Z0-9:]+|f_auto|q_auto)[^/]*\/)?/, '/upload/f_auto,q_auto,w_400/');
        }

        // Cache public store data for 30 seconds in browser, 60s on CDN
        res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
        // Return store with wallpaperUrl included
        res.json({
            _id: store._id,
            name: store.name,
            address: store.address,
            phone: store.phone,
            logo: optimizedLogo,
            description: store.description,
            facebookUrl: store.facebookUrl,
            tiktokUrl: store.tiktokUrl,
            websiteUrl: store.websiteUrl,
            telegramLinks: store.telegramLinks,
            banner: store.banner,
            wallpaperUrl: store.wallpaperUrl, // ADD THIS LINE
            slug: store.slug,
            settings: store.settings,
            createdAt: store.createdAt
        });

    } catch (error) {
        console.error('Error fetching store by slug:', error);
        res.status(500).json({ message: error.message });
    }
});

// @desc    Get all stores (Superadmin only - for managing slugs)
// @route   GET /api/stores
// @access  Private (Superadmin only)
router.get('/', protect, authorizeRoles('superadmin'), async (req, res) => {
    try {
        const stores = await Store.find()
            .populate('admin', 'name email')
            .sort({ createdAt: -1 });
        
        res.json({
            stores,
            total: stores.length
        });
    } catch (error) {
        console.error('Error fetching stores:', error);
        res.status(500).json({ message: error.message });
    }
});

// @desc    Update store slug (Superadmin only)
// @route   PUT /api/stores/:id/slug
// @access  Private (Superadmin only)
router.put('/:id/slug', protect, authorizeRoles('superadmin'), async (req, res) => {
    try {
        const { slug } = req.body;
        
        if (!slug) {
            return res.status(400).json({ message: 'Slug is required' });
        }

        const slugRegex = /^[a-z0-9-]+$/;
        if (!slugRegex.test(slug)) {
            return res.status(400).json({ 
                message: 'Slug can only contain lowercase letters, numbers, and hyphens' 
            });
        }

        if (slug.length < 2 || slug.length > 50) {
            return res.status(400).json({ 
                message: 'Slug must be between 2 and 50 characters' 
            });
        }

        const store = await Store.findById(req.params.id);
        
        if (!store) {
            return res.status(404).json({ message: 'Store not found' });
        }

        if (slug !== store.slug) {
            const existingStore = await Store.findOne({ 
                slug: slug,
                _id: { $ne: store._id }
            });
            
            if (existingStore) {
                return res.status(409).json({ message: 'Slug is already in use by another store' });
            }
        }

        store.slug = slug.toLowerCase().trim();
        await store.save();

        res.json({
            _id: store._id,
            name: store.name,
            slug: store.slug,
            admin: store.admin,
            message: 'Store slug updated successfully'
        });

    } catch (error) {
        console.error('Error updating store slug:', error);
        
        if (error.name === 'ValidationError') {
            const errors = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({ message: `Validation error: ${errors.join(', ')}` });
        }
        
        res.status(500).json({ message: error.message });
    }
});

// @desc    Get store by ID (Superadmin only)
// @route   GET /api/stores/:id
// @access  Private (Superadmin only)
router.get('/:id', protect, authorizeRoles('superadmin'), async (req, res) => {
    try {
        const store = await Store.findById(req.params.id)
            .populate('admin', 'name email');
        
        if (!store) {
            return res.status(404).json({ message: 'Store not found' });
        }

        res.json(store);
    } catch (error) {
        console.error('Error fetching store:', error);
        res.status(500).json({ message: error.message });
    }
});

// @desc    Update store wallpaper (Admin only)
// @route   PATCH /api/stores/:id/wallpaper
// @access  Private (Admin only)
router.patch('/:id/wallpaper', protect, authorizeRoles('admin'), async (req, res) => {
    try {
        const { wallpaperUrl } = req.body;
        
        // Find store and verify admin ownership
        const store = await Store.findById(req.params.id);
        if (!store) {
            return res.status(404).json({ message: 'Store not found' });
        }

        // Check if the current user owns this store
        if (store.admin.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to update this store' });
        }

        // Update wallpaper (can be empty string to remove)
        store.wallpaperUrl = wallpaperUrl || '';
        await store.save();

        res.json({
            message: 'Wallpaper updated successfully',
            store: store
        });

    } catch (error) {
        console.error('Error updating store wallpaper:', error);
        res.status(500).json({ message: error.message });
    }
});
// @desc    Update store wallpaper
// @route   PATCH /api/stores/:id/wallpaper
// @access  Private (Admin & Superadmin)
router.patch('/:id/wallpaper', protect, authorizeRoles('admin', 'superadmin'), async (req, res) => {
    try {
        const { wallpaperUrl } = req.body;
        
        console.log('🎨 Updating store wallpaper:', { 
            storeId: req.params.id, 
            wallpaperUrl,
            userId: req.user._id 
        });

        // Find store and check ownership
        const store = await Store.findById(req.params.id);
        
        if (!store) {
            return res.status(404).json({ 
                success: false,
                message: 'Store not found' 
            });
        }

        // Check if user owns this store or is superadmin
        if (store.admin.toString() !== req.user._id.toString() && req.user.role !== 'superadmin') {
            return res.status(403).json({ 
                success: false,
                message: 'Not authorized to update this store' 
            });
        }

        // Validate wallpaper URL if provided
        if (wallpaperUrl && wallpaperUrl.trim() !== '') {
            const validator = require('validator');
            if (!validator.isURL(wallpaperUrl, {
                protocols: ['http', 'https'],
                require_protocol: true,
                require_valid_protocol: true
            })) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid wallpaper URL format'
                });
            }
        }

        // Update wallpaper
        store.wallpaperUrl = wallpaperUrl || '';
        await store.save();

        console.log('✅ Store wallpaper updated successfully:', {
            storeName: store.name,
            wallpaperUrl: store.wallpaperUrl
        });
        
        res.json({
            success: true,
            message: 'Store wallpaper updated successfully',
            store: {
                _id: store._id,
                name: store.name,
                wallpaperUrl: store.wallpaperUrl
            }
        });

    } catch (error) {
        console.error('❌ Error updating store wallpaper:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating store wallpaper',
            error: error.message
        });
    }
});
// @desc    Get all wallpapers (for admin selection)
// @route   GET /api/wallpapers
// @access  Private (Admin & Superadmin)
router.get('/', protect, authorizeRoles('admin', 'superadmin'), async (req, res) => {
    try {
        console.log('📥 Fetching wallpapers for user:', {
            userId: req.user._id,
            role: req.user.role,
            email: req.user.email
        });

        // Allow both admin and superadmin to see all wallpapers
        const wallpapers = await Wallpaper.getAllWithUploader();
        
        console.log('✅ Found wallpapers:', {
            count: wallpapers.length,
            wallpapers: wallpapers.map(w => ({
                id: w._id,
                name: w.name,
                imageUrl: w.imageUrl,
                uploadedBy: w.uploadedBy?.name
            }))
        });
        
        res.json({
            success: true,
            wallpapers: wallpapers,
            total: wallpapers.length
        });
    } catch (error) {
        console.error('❌ Error fetching wallpapers:', error);
        res.status(500).json({ 
            success: false,
            message: error.message 
        });
    }
});

module.exports = router;
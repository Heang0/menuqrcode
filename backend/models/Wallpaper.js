// qr-digital-menu-system/backend/models/Wallpaper.js

const mongoose = require('mongoose');

const wallpaperSchema = mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Please add a wallpaper name'],
            trim: true,
            maxlength: [100, 'Wallpaper name cannot be more than 100 characters']
        },
        imageUrl: {
            type: String,
            required: [true, 'Please add an image URL']
        },
        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        }
    },
    {
        timestamps: true
    }
);

wallpaperSchema.statics.getAllWithUploader = function() {
    return this.find().populate('uploadedBy', 'name email role').sort({ createdAt: -1 });
};

const Wallpaper = mongoose.model('Wallpaper', wallpaperSchema);
module.exports = Wallpaper;

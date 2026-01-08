const multer = require('multer');
const path = require('path');
const cloudinary = require('../config/cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// Configure Cloudinary storage
const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req, file) => {
        // Determine folder and resource type based on file type
        const isPdf = file.mimetype === 'application/pdf';

        return {
            folder: isPdf ? 'skillhub/pdfs' : 'skillhub/images',
            resource_type: isPdf ? 'raw' : 'image',
            allowed_formats: isPdf ? ['pdf'] : ['jpg', 'jpeg', 'png'],
            public_id: `${file.fieldname}-${Date.now()}`,
        };
    },
});

const checkFileType = (file, cb) => {
    const filetypes = /jpg|jpeg|png|pdf/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);

    if (extname && mimetype) {
        return cb(null, true);
    }
    // Allow PDF specifically if check failed above but extension is pdf
    if (file.mimetype === 'application/pdf') {
        return cb(null, true);
    }
    cb('Images and PDFs only!');
};

const upload = multer({
    storage,
    fileFilter: checkFileType,
});

module.exports = upload;

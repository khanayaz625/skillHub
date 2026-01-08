const Book = require('../models/Book');
const { PDFDocument } = require('pdf-lib');
const cloudinary = require('../config/cloudinary');
const axios = require('axios');


// @desc    Get all books
// @route   GET /api/books
// @access  Public
const getBooks = async (req, res) => {
    try {
        const books = await Book.find({});
        res.json(books);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Get book by ID
// @route   GET /api/books/:id
// @access  Public
const getBookById = async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);
        if (book) {
            res.json(book);
        } else {
            res.status(404).json({ message: 'Book not found' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Create a book
// @route   POST /api/books
// @access  Private/Admin
const createBook = async (req, res) => {
    try {
        const { title, description, price, previewPages } = req.body;

        // Files are in req.files (using multers fields) or req.file
        // We expect coverImage and pdf

        // Validating basic existence
        if (!req.files || !req.files.coverImage || !req.files.pdf) {
            return res.status(400).json({ message: 'Please upload both cover image and PDF' });
        }

        // With Cloudinary, we get the URL in the 'path' field
        const coverImage = req.files.coverImage[0].path;
        const pdfUrl = req.files.pdf[0].path;

        const book = new Book({
            title,
            description,
            price,
            coverImage,
            pdfUrl,
            previewPages: previewPages || 2
        });

        const createdBook = await book.save();
        res.status(201).json(createdBook);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Get book preview (first n pages)
// @route   GET /api/books/preview/:id
// @access  Public
// @desc    Get book preview (first n pages)
// @route   GET /api/books/preview/:id
// @access  Public
const getPreview = async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);
        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        if (!book.pdfUrl) {
            return res.status(404).json({ message: 'File not found' });
        }

        // Fetch PDF from Cloudinary
        const response = await axios.get(book.pdfUrl, { responseType: 'arraybuffer' });
        const existingPdfBytes = response.data;

        const pdfDoc = await PDFDocument.load(existingPdfBytes);

        const totalPages = pdfDoc.getPageCount();

        // Show Cover Page (0) + 2 Content Pages = 3 Pages Total
        const startPage = 0;
        const desiredCount = 3;

        const pageIndices = [];
        for (let i = 0; i < desiredCount; i++) {
            if (startPage + i < totalPages) {
                pageIndices.push(startPage + i);
            }
        }

        // Fallback for empty indices (shouldn't happen if totalPages > 0 and startPage=0)
        if (pageIndices.length === 0 && totalPages > 0) {
            pageIndices.push(0);
        }

        const previewDoc = await PDFDocument.create();
        const pages = await previewDoc.copyPages(pdfDoc, pageIndices);

        pages.forEach(page => previewDoc.addPage(page));

        const pdfBytes = await previewDoc.save();

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Length': pdfBytes.length,
        });

        res.send(Buffer.from(pdfBytes));

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Preview generation failed' });
    }
};

// @desc    Delete a book
// @route   DELETE /api/books/:id
// @access  Private/Admin
const deleteBook = async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);

        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        // Delete files from Cloudinary
        // Extract public_id from Cloudinary URL
        const deleteFromCloudinary = async (url, resourceType = 'image') => {
            try {
                if (url && url.includes('cloudinary')) {
                    // Extract public_id from URL
                    // Example: https://res.cloudinary.com/cloud-name/image/upload/v1234/folder/file.jpg
                    const parts = url.split('/');
                    const uploadIndex = parts.indexOf('upload');
                    if (uploadIndex !== -1 && uploadIndex + 2 < parts.length) {
                        // Get everything after /upload/vXXXX/ 
                        const publicIdWithExt = parts.slice(uploadIndex + 2).join('/');
                        // Remove file extension for images, keep for raw files
                        const publicId = resourceType === 'raw'
                            ? publicIdWithExt
                            : publicIdWithExt.replace(/\.[^/.]+$/, '');
                        await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
                    }
                }
            } catch (error) {
                console.error('Error deleting from Cloudinary:', error);
            }
        };

        await deleteFromCloudinary(book.coverImage, 'image');
        await deleteFromCloudinary(book.pdfUrl, 'raw');

        await book.deleteOne();
        res.json({ message: 'Book removed' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Update a book
// @route   PUT /api/books/:id
// @access  Private/Admin
// @desc    Update a book
// @route   PUT /api/books/:id
// @access  Private/Admin
const updateBook = async (req, res) => {
    try {
        const { title, description, price, previewPages } = req.body;
        const book = await Book.findById(req.params.id);

        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        book.title = title || book.title;
        book.description = description || book.description;
        book.price = price || book.price;
        book.previewPages = previewPages || book.previewPages;

        // Helper to delete from Cloudinary
        const deleteFromCloudinary = async (url, resourceType = 'image') => {
            try {
                if (url && url.includes('cloudinary')) {
                    const parts = url.split('/');
                    const uploadIndex = parts.indexOf('upload');
                    if (uploadIndex !== -1 && uploadIndex + 2 < parts.length) {
                        const publicIdWithExt = parts.slice(uploadIndex + 2).join('/');
                        const publicId = resourceType === 'raw'
                            ? publicIdWithExt
                            : publicIdWithExt.replace(/\.[^/.]+$/, '');
                        await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
                    }
                }
            } catch (error) {
                console.error('Error deleting from Cloudinary:', error);
            }
        };

        if (req.files && req.files.coverImage) {
            // Delete old cover
            if (book.coverImage) {
                await deleteFromCloudinary(book.coverImage, 'image');
            }
            book.coverImage = req.files.coverImage[0].path;
        }

        if (req.files && req.files.pdf) {
            // Delete old PDF
            if (book.pdfUrl) {
                await deleteFromCloudinary(book.pdfUrl, 'raw');
            }
            book.pdfUrl = req.files.pdf[0].path;
        }

        const updatedBook = await book.save();
        res.json(updatedBook);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Download book PDF
// @route   GET /api/books/download/:id
// @access  Private
const downloadBook = async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);
        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        // Check if user has purchased the book
        // Admin can always download
        const isPurchased = req.user.purchasedBooks.includes(req.params.id);
        const isAdmin = req.user.role === 'admin';

        if (!isPurchased && !isAdmin) {
            return res.status(403).json({ message: 'You have not purchased this book' });
        }

        if (!book.pdfUrl) {
            return res.status(404).json({ message: 'File not found' });
        }

        // Stream from Cloudinary
        const response = await axios({
            url: book.pdfUrl,
            method: 'GET',
            responseType: 'stream'
        });

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${book.title.replace(/[^a-zA-Z0-9]/g, '_')}.pdf"`,
        });

        response.data.pipe(res);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

module.exports = {
    getBooks,
    getBookById,
    createBook,
    getPreview,
    deleteBook,
    updateBook,
    downloadBook
};

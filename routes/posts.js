const express = require('express');
const router = express.Router();
const Post = require('../models/Post');
const Author = require('../models/Author');
const upload = require('../middleware/upload');
const {
  validatePost,
  validateObjectId,
  validatePagination,
} = require('../middleware/validation');

/**
 * @swagger
 * /api/posts:
 *   get:
 *     summary: Get all posts
 *     tags: [Posts]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *         description: Number of posts per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by title or content
 *       - in: query
 *         name: author
 *         schema:
 *           type: string
 *         description: Filter by author ID
 *       - in: query
 *         name: tags
 *         schema:
 *           type: string
 *         description: Filter by tags (comma-separated)
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, published, archived]
 *         description: Filter by status
 *     responses:
 *       200:
 *         description: List of posts
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 posts:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Post'
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     pages:
 *                       type: integer
 */
router.get('/', validatePagination, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const search = req.query.search;
    const author = req.query.author;
    const tags = req.query.tags;
    const status = req.query.status;

    let query = {};

    // Search by title or content
    if (search) {
      query.$text = { $search: search };
    }

    // Filter by author
    if (author) {
      query.author = author;
    }

    // Filter by tags
    if (tags) {
      const tagArray = tags.split(',').map((tag) => tag.trim());
      query.tags = { $in: tagArray };
    }

    // Filter by status
    if (status) {
      query.status = status;
    }

    const [posts, total] = await Promise.all([
      Post.find(query)
        .populate('author', 'name email avatar')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 }),
      Post.countDocuments(query),
    ]);

    res.json({
      posts,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/posts/{id}:
 *   get:
 *     summary: Get post by ID
 *     tags: [Posts]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Post ID
 *     responses:
 *       200:
 *         description: Post details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Post'
 *       404:
 *         description: Post not found
 */
router.get('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'name email avatar bio')
      .populate({
        path: 'comments',
        populate: {
          path: 'author',
          select: 'name email avatar',
        },
        options: { sort: { createdAt: -1 } },
      });

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    res.json(post);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/posts:
 *   post:
 *     summary: Create a new post
 *     tags: [Posts]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - content
 *               - author
 *             properties:
 *               title:
 *                 type: string
 *               content:
 *                 type: string
 *               author:
 *                 type: string
 *               tags:
 *                 type: string
 *                 description: Comma-separated tags
 *               status:
 *                 type: string
 *                 enum: [draft, published, archived]
 *               image:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Post created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Post'
 *       400:
 *         description: Validation error
 */
router.post('/', upload.single('image'), async (req, res) => {
  try {
    // Manual validation for multipart form data
    const { title, content, author, tags, status } = req.body;

    if (!title || !content || !author) {
      return res
        .status(400)
        .json({ error: 'Title, content, and author are required' });
    }

    // Check if author exists
    const authorExists = await Author.findById(author);
    if (!authorExists) {
      return res.status(400).json({ error: 'Author not found' });
    }

    const postData = {
      title,
      content,
      author,
      status: status || 'published',
    };

    // Process tags
    if (tags) {
      postData.tags = tags
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag);
    }

    // Add image if uploaded
    if (req.file) {
      postData.image = `/uploads/${req.file.filename}`;
    }

    const post = new Post(postData);
    await post.save();

    // Populate author info before sending response
    await post.populate('author', 'name email avatar');

    res.status(201).json(post);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/posts/{id}:
 *   put:
 *     summary: Update post
 *     tags: [Posts]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Post ID
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               content:
 *                 type: string
 *               author:
 *                 type: string
 *               tags:
 *                 type: string
 *                 description: Comma-separated tags
 *               status:
 *                 type: string
 *                 enum: [draft, published, archived]
 *               image:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Post updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Post'
 *       404:
 *         description: Post not found
 */
router.put(
  '/:id',
  validateObjectId('id'),
  upload.single('image'),
  async (req, res) => {
    try {
      const { title, content, author, tags, status } = req.body;

      const updateData = {};

      if (title) updateData.title = title;
      if (content) updateData.content = content;
      if (author) {
        // Check if author exists
        const authorExists = await Author.findById(author);
        if (!authorExists) {
          return res.status(400).json({ error: 'Author not found' });
        }
        updateData.author = author;
      }
      if (status) updateData.status = status;

      // Process tags
      if (tags) {
        updateData.tags = tags
          .split(',')
          .map((tag) => tag.trim())
          .filter((tag) => tag);
      }

      // Add image if uploaded
      if (req.file) {
        updateData.image = `/uploads/${req.file.filename}`;
      }

      const post = await Post.findByIdAndUpdate(req.params.id, updateData, {
        new: true,
        runValidators: true,
      }).populate('author', 'name email avatar');

      if (!post) {
        return res.status(404).json({ error: 'Post not found' });
      }

      res.json(post);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

/**
 * @swagger
 * /api/posts/{id}:
 *   delete:
 *     summary: Delete post
 *     tags: [Posts]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Post ID
 *     responses:
 *       200:
 *         description: Post deleted successfully
 *       404:
 *         description: Post not found
 */
router.delete('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const post = await Post.findByIdAndDelete(req.params.id);

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Clean up related data
    const Comment = require('../models/Comment');
    const Like = require('../models/Like');

    await Promise.all([
      Comment.deleteMany({ post: req.params.id }),
      Like.deleteMany({ post: req.params.id }),
    ]);

    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/posts/{id}/comments:
 *   get:
 *     summary: Get comments for a post
 *     tags: [Posts]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Post ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *         description: Number of comments per page
 *     responses:
 *       200:
 *         description: List of comments for the post
 *       404:
 *         description: Post not found
 */
router.get(
  '/:id/comments',
  validateObjectId('id'),
  validatePagination,
  async (req, res) => {
    try {
      const Comment = require('../models/Comment');

      const post = await Post.findById(req.params.id);
      if (!post) {
        return res.status(404).json({ error: 'Post not found' });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      const [comments, total] = await Promise.all([
        Comment.find({ post: req.params.id })
          .populate('author', 'name email avatar')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 }),
        Comment.countDocuments({ post: req.params.id }),
      ]);

      res.json({
        comments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

/**
 * @swagger
 * /api/posts/{id}/likes:
 *   get:
 *     summary: Get likes for a post
 *     tags: [Posts]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Post ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *         description: Number of likes per page
 *     responses:
 *       200:
 *         description: List of likes for the post
 *       404:
 *         description: Post not found
 */
router.get(
  '/:id/likes',
  validateObjectId('id'),
  validatePagination,
  async (req, res) => {
    try {
      const Like = require('../models/Like');

      const post = await Post.findById(req.params.id);
      if (!post) {
        return res.status(404).json({ error: 'Post not found' });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      const [likes, total] = await Promise.all([
        Like.find({ post: req.params.id })
          .populate('author', 'name email avatar')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 }),
        Like.countDocuments({ post: req.params.id }),
      ]);

      res.json({
        likes,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

module.exports = router;

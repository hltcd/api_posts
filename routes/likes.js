const express = require('express');
const router = express.Router();
const Like = require('../models/Like');
const Post = require('../models/Post');
const Author = require('../models/Author');
const {
  validateLike,
  validateObjectId,
  validatePagination,
} = require('../middleware/validation');

/**
 * @swagger
 * /api/likes:
 *   get:
 *     summary: Get all likes
 *     tags: [Likes]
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
 *         description: Number of likes per page
 *       - in: query
 *         name: post
 *         schema:
 *           type: string
 *         description: Filter by post ID
 *       - in: query
 *         name: author
 *         schema:
 *           type: string
 *         description: Filter by author ID
 *     responses:
 *       200:
 *         description: List of likes
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 likes:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Like'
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
    const post = req.query.post;
    const author = req.query.author;

    let query = {};

    // Filter by post
    if (post) {
      query.post = post;
    }

    // Filter by author
    if (author) {
      query.author = author;
    }

    const [likes, total] = await Promise.all([
      Like.find(query)
        .populate('author', 'name email avatar')
        .populate('post', 'title')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 }),
      Like.countDocuments(query),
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
});

/**
 * @swagger
 * /api/likes/{id}:
 *   get:
 *     summary: Get like by ID
 *     tags: [Likes]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Like ID
 *     responses:
 *       200:
 *         description: Like details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Like'
 *       404:
 *         description: Like not found
 */
router.get('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const like = await Like.findById(req.params.id)
      .populate('author', 'name email avatar bio')
      .populate('post', 'title content');

    if (!like) {
      return res.status(404).json({ error: 'Like not found' });
    }

    res.json(like);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/likes:
 *   post:
 *     summary: Create a new like (like a post)
 *     tags: [Likes]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - author
 *               - post
 *             properties:
 *               author:
 *                 type: string
 *               post:
 *                 type: string
 *     responses:
 *       201:
 *         description: Like created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Like'
 *       400:
 *         description: Validation error or already liked
 */
router.post('/', validateLike, async (req, res) => {
  try {
    const { author, post } = req.body;

    // Check if author exists
    const authorExists = await Author.findById(author);
    if (!authorExists) {
      return res.status(400).json({ error: 'Author not found' });
    }

    // Check if post exists
    const postExists = await Post.findById(post);
    if (!postExists) {
      return res.status(400).json({ error: 'Post not found' });
    }

    // Check if already liked
    const existingLike = await Like.findOne({ author, post });
    if (existingLike) {
      return res
        .status(400)
        .json({ error: 'Post already liked by this author' });
    }

    const like = new Like({
      author,
      post,
    });

    await like.save();

    // Populate author and post info before sending response
    await like.populate([
      { path: 'author', select: 'name email avatar' },
      { path: 'post', select: 'title' },
    ]);

    res.status(201).json(like);
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(400)
        .json({ error: 'Post already liked by this author' });
    }
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/likes/{id}:
 *   delete:
 *     summary: Delete like (unlike a post)
 *     tags: [Likes]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Like ID
 *     responses:
 *       200:
 *         description: Like deleted successfully
 *       404:
 *         description: Like not found
 */
router.delete('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const like = await Like.findByIdAndDelete(req.params.id);

    if (!like) {
      return res.status(404).json({ error: 'Like not found' });
    }

    res.json({ message: 'Like deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/likes/toggle:
 *   post:
 *     summary: Toggle like (like/unlike a post)
 *     tags: [Likes]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - author
 *               - post
 *             properties:
 *               author:
 *                 type: string
 *               post:
 *                 type: string
 *     responses:
 *       200:
 *         description: Like toggled successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 action:
 *                   type: string
 *                   enum: [liked, unliked]
 *                 like:
 *                   $ref: '#/components/schemas/Like'
 *       400:
 *         description: Validation error
 */
router.post('/toggle', validateLike, async (req, res) => {
  try {
    const { author, post } = req.body;

    // Check if author exists
    const authorExists = await Author.findById(author);
    if (!authorExists) {
      return res.status(400).json({ error: 'Author not found' });
    }

    // Check if post exists
    const postExists = await Post.findById(post);
    if (!postExists) {
      return res.status(400).json({ error: 'Post not found' });
    }

    // Check if already liked
    const existingLike = await Like.findOne({ author, post });

    if (existingLike) {
      // Unlike the post
      await Like.findByIdAndDelete(existingLike._id);
      res.json({
        action: 'unliked',
        message: 'Post unliked successfully',
      });
    } else {
      // Like the post
      const like = new Like({ author, post });
      await like.save();

      // Populate author and post info before sending response
      await like.populate([
        { path: 'author', select: 'name email avatar' },
        { path: 'post', select: 'title' },
      ]);

      res.json({
        action: 'liked',
        like,
        message: 'Post liked successfully',
      });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/likes/post/{postId}:
 *   get:
 *     summary: Get likes by post ID
 *     tags: [Likes]
 *     parameters:
 *       - in: path
 *         name: postId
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
  '/post/:postId',
  validateObjectId('postId'),
  validatePagination,
  async (req, res) => {
    try {
      // Check if post exists
      const postExists = await Post.findById(req.params.postId);
      if (!postExists) {
        return res.status(404).json({ error: 'Post not found' });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      const [likes, total] = await Promise.all([
        Like.find({ post: req.params.postId })
          .populate('author', 'name email avatar')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 }),
        Like.countDocuments({ post: req.params.postId }),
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

/**
 * @swagger
 * /api/likes/author/{authorId}:
 *   get:
 *     summary: Get likes by author ID
 *     tags: [Likes]
 *     parameters:
 *       - in: path
 *         name: authorId
 *         required: true
 *         schema:
 *           type: string
 *         description: Author ID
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
 *         description: List of likes by the author
 *       404:
 *         description: Author not found
 */
router.get(
  '/author/:authorId',
  validateObjectId('authorId'),
  validatePagination,
  async (req, res) => {
    try {
      // Check if author exists
      const authorExists = await Author.findById(req.params.authorId);
      if (!authorExists) {
        return res.status(404).json({ error: 'Author not found' });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      const [likes, total] = await Promise.all([
        Like.find({ author: req.params.authorId })
          .populate('post', 'title content author')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 }),
        Like.countDocuments({ author: req.params.authorId }),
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

/**
 * @swagger
 * /api/likes/check:
 *   post:
 *     summary: Check if author has liked a post
 *     tags: [Likes]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - author
 *               - post
 *             properties:
 *               author:
 *                 type: string
 *               post:
 *                 type: string
 *     responses:
 *       200:
 *         description: Like status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 liked:
 *                   type: boolean
 *                 like:
 *                   $ref: '#/components/schemas/Like'
 *       400:
 *         description: Validation error
 */
router.post('/check', validateLike, async (req, res) => {
  try {
    const { author, post } = req.body;

    // Check if author exists
    const authorExists = await Author.findById(author);
    if (!authorExists) {
      return res.status(400).json({ error: 'Author not found' });
    }

    // Check if post exists
    const postExists = await Post.findById(post);
    if (!postExists) {
      return res.status(400).json({ error: 'Post not found' });
    }

    const like = await Like.findOne({ author, post })
      .populate('author', 'name email avatar')
      .populate('post', 'title');

    res.json({
      liked: !!like,
      like: like || null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

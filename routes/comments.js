const express = require('express');
const router = express.Router();
const Comment = require('../models/Comment');
const Post = require('../models/Post');
const Author = require('../models/Author');
const {
  validateComment,
  validateObjectId,
  validatePagination,
} = require('../middleware/validation');

/**
 * @swagger
 * /api/comments:
 *   get:
 *     summary: Get all comments
 *     tags: [Comments]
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
 *         description: Number of comments per page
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
 *         description: List of comments
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 comments:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Comment'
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

    const [comments, total] = await Promise.all([
      Comment.find(query)
        .populate('author', 'name email avatar')
        .populate('post', 'title')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 }),
      Comment.countDocuments(query),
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
});

/**
 * @swagger
 * /api/comments/{id}:
 *   get:
 *     summary: Get comment by ID
 *     tags: [Comments]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Comment ID
 *     responses:
 *       200:
 *         description: Comment details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Comment'
 *       404:
 *         description: Comment not found
 */
router.get('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id)
      .populate('author', 'name email avatar bio')
      .populate('post', 'title content');

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    res.json(comment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/comments:
 *   post:
 *     summary: Create a new comment
 *     tags: [Comments]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *               - author
 *               - post
 *             properties:
 *               content:
 *                 type: string
 *               author:
 *                 type: string
 *               post:
 *                 type: string
 *     responses:
 *       201:
 *         description: Comment created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Comment'
 *       400:
 *         description: Validation error
 */
router.post('/', validateComment, async (req, res) => {
  try {
    const { content, author, post } = req.body;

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

    const comment = new Comment({
      content,
      author,
      post,
    });

    await comment.save();

    // Populate author and post info before sending response
    await comment.populate([
      { path: 'author', select: 'name email avatar' },
      { path: 'post', select: 'title' },
    ]);

    res.status(201).json(comment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/comments/{id}:
 *   put:
 *     summary: Update comment
 *     tags: [Comments]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Comment ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               content:
 *                 type: string
 *               author:
 *                 type: string
 *               post:
 *                 type: string
 *     responses:
 *       200:
 *         description: Comment updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Comment'
 *       404:
 *         description: Comment not found
 */
router.put('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const { content, author, post } = req.body;

    const updateData = {};

    if (content) updateData.content = content;

    if (author) {
      // Check if author exists
      const authorExists = await Author.findById(author);
      if (!authorExists) {
        return res.status(400).json({ error: 'Author not found' });
      }
      updateData.author = author;
    }

    if (post) {
      // Check if post exists
      const postExists = await Post.findById(post);
      if (!postExists) {
        return res.status(400).json({ error: 'Post not found' });
      }
      updateData.post = post;
    }

    const comment = await Comment.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).populate([
      { path: 'author', select: 'name email avatar' },
      { path: 'post', select: 'title' },
    ]);

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    res.json(comment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/comments/{id}:
 *   delete:
 *     summary: Delete comment
 *     tags: [Comments]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Comment ID
 *     responses:
 *       200:
 *         description: Comment deleted successfully
 *       404:
 *         description: Comment not found
 */
router.delete('/:id', validateObjectId('id'), async (req, res) => {
  try {
    const comment = await Comment.findByIdAndDelete(req.params.id);

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    res.json({ message: 'Comment deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/comments/post/{postId}:
 *   get:
 *     summary: Get comments by post ID
 *     tags: [Comments]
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
 *         description: Number of comments per page
 *     responses:
 *       200:
 *         description: List of comments for the post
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

      const [comments, total] = await Promise.all([
        Comment.find({ post: req.params.postId })
          .populate('author', 'name email avatar')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 }),
        Comment.countDocuments({ post: req.params.postId }),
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
 * /api/comments/author/{authorId}:
 *   get:
 *     summary: Get comments by author ID
 *     tags: [Comments]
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
 *         description: Number of comments per page
 *     responses:
 *       200:
 *         description: List of comments by the author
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

      const [comments, total] = await Promise.all([
        Comment.find({ author: req.params.authorId })
          .populate('post', 'title')
          .skip(skip)
          .limit(limit)
          .sort({ createdAt: -1 }),
        Comment.countDocuments({ author: req.params.authorId }),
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

module.exports = router;

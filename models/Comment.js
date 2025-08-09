const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    content: {
      type: String,
      required: [true, 'Content is required'],
      trim: true,
      minlength: [1, 'Content must be at least 1 character long'],
      maxlength: [1000, 'Content cannot exceed 1000 characters'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Author',
      required: [true, 'Author is required'],
    },
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: [true, 'Post is required'],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes for better performance
commentSchema.index({ post: 1, createdAt: -1 });
commentSchema.index({ author: 1 });

// Middleware to update post comments count after save
commentSchema.post('save', async function () {
  const Post = mongoose.model('Post');
  const post = await Post.findById(this.post);
  if (post) {
    await post.updateCounts();
  }
});

// Middleware to update post comments count after remove
commentSchema.post('findOneAndDelete', async function (doc) {
  if (doc) {
    const Post = mongoose.model('Post');
    const post = await Post.findById(doc.post);
    if (post) {
      await post.updateCounts();
    }
  }
});

module.exports = mongoose.model('Comment', commentSchema);

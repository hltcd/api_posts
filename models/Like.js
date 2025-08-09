const mongoose = require('mongoose');

const likeSchema = new mongoose.Schema(
  {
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
  }
);

// Compound index to ensure one like per author per post
likeSchema.index({ author: 1, post: 1 }, { unique: true });

// Indexes for better performance
likeSchema.index({ post: 1 });
likeSchema.index({ author: 1 });

// Middleware to update post likes count after save
likeSchema.post('save', async function () {
  const Post = mongoose.model('Post');
  const post = await Post.findById(this.post);
  if (post) {
    await post.updateCounts();
  }
});

// Middleware to update post likes count after remove
likeSchema.post('findOneAndDelete', async function (doc) {
  if (doc) {
    const Post = mongoose.model('Post');
    const post = await Post.findById(doc.post);
    if (post) {
      await post.updateCounts();
    }
  }
});

module.exports = mongoose.model('Like', likeSchema);

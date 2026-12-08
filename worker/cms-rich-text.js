function cmsSanitizeArticleHtml(value) {
  return normalizeArticleHtml(value, { imageAllowed: cmsImageAllowed, lazyImages: true });
}

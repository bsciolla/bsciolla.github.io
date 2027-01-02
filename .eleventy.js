const { DateTime } = require("luxon");

module.exports = function(eleventyConfig) {
  // Ignore README.md - don't process it as a template
  eleventyConfig.ignores.add("README.md");

  // Copy static files
  eleventyConfig.addPassthroughCopy("demo.html");
  eleventyConfig.addPassthroughCopy("digger.html");
  eleventyConfig.addPassthroughCopy("digger");
  eleventyConfig.addPassthroughCopy("roads.html");
  eleventyConfig.addPassthroughCopy("roads");
  eleventyConfig.addPassthroughCopy({ "node_modules/pixi.js/dist/pixi.min.js": "lib/pixi.min.js" });
  // CSS is included via Nunjucks, no need to passthrough
  eleventyConfig.addPassthroughCopy("doc.js");

  // Date filter
  eleventyConfig.addFilter("dateDisplay", (dateObj) => {
    return DateTime.fromJSDate(dateObj).toLocaleString(DateTime.DATE_MED);
  });

  // Limit filter for lists
  eleventyConfig.addFilter("limit", (arr, limit) => {
    return arr.slice(0, limit);
  });

  // Collections for posts
  eleventyConfig.addCollection("posts", function(collectionApi) {
    return collectionApi.getFilteredByTag("post").sort((a, b) => {
      return b.date - a.date;
    });
  });

  return {
    dir: {
      input: ".",
      output: "_site",
      includes: "_includes",
      layouts: "_includes"
    },
    templateFormats: ["md", "njk", "html"],
    markdownTemplateEngine: "njk"
  };
};

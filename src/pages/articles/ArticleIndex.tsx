import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Container from "../../design-system/components/Container";
import HeroIntro from "../../design-system/components/HeroIntro";
import {
  articleMetadata,
  formatArticleDate,
  getArticlePath,
} from "../../content/articles/manifest";
import { getRouteMetadata } from "../../app/routeMetadata";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import "./article-index.css";

const articlesMetadata = getRouteMetadata(publicRoutePaths.articles);

export default function ArticleIndex() {
  useDocumentMetadata(articlesMetadata.title, articlesMetadata.description);

  return (
    <main className="site-page article-index">
      <header
        className="site-hero site-hero-surface article-index__hero"
        aria-labelledby="article-index-title"
      >
        <Container>
          <HeroIntro eyebrow="Vive Counselling" id="article-index-title">
            Psychology and counselling articles
          </HeroIntro>
        </Container>
      </header>

      <Container className="article-index__content">
        {articleMetadata.length > 0 ? (
          <ol className="article-index__list" aria-label="Published articles" role="list">
            {articleMetadata.map((article) => (
              <li key={article.slug}>
                <article className="article-index__entry">
                  <Link
                    className="article-index__article-link"
                    to={getArticlePath(article.slug)}
                    aria-labelledby={`article-title-${article.slug}`}
                  >
                    <div className="article-index__meta">
                      <span className="article-index__topic">{article.topic}</span>
                      <time dateTime={article.publishedAt}>
                        {formatArticleDate(article.publishedAt)}
                      </time>
                    </div>
                    <h2 id={`article-title-${article.slug}`}>{article.title}</h2>
                    <p className="site-reading">{article.description}</p>
                    <footer className="article-index__details">
                      <span className="article-index__author">{article.author}</span>
                      <span className="article-index__read">
                        Read article <ArrowRight className="site-arrow" size={18} aria-hidden="true" />
                      </span>
                    </footer>
                  </Link>
                </article>
              </li>
            ))}
          </ol>
        ) : (
          <p className="article-index__empty">No articles have been published yet.</p>
        )}
      </Container>
    </main>
  );
}

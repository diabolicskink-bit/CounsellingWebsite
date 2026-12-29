import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import Container from "../../design-system/components/Container";
import ArticleMarkdown from "./ArticleMarkdown";
import ArticleReferences from "./ArticleReferences";
import ArticleHero from "../../design-system/components/ArticleHero";
import { getArticleBySlug, type Article } from "../../content/articles/articles";
import { getArticleDocumentMetadata } from "../../content/articles/manifest";
import { publicRoutePaths } from "../../app/routes";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import "./articles.css";
import NotFound from "../not-found/NotFound";

function PublishedArticlePage({ article }: { article: Article }) {
  const { description, title } = getArticleDocumentMetadata(article);
  useDocumentMetadata(title, description);

  return (
    <main className="site-page article-page">
      <article>
        <ArticleHero article={article} />

        <div className="article-page__reading-area">
          <Container className="article-page__reading-inner site-text-links">
            {article.sourceNote ? (
              <aside className="article-page__source-note" aria-labelledby="article-source-note-title">
                <h2 className="site-label site-label--small" id="article-source-note-title">Publication note</h2>
                <p>{article.sourceNote}</p>
              </aside>
            ) : null}

            <ArticleMarkdown body={article.body} />
            <ArticleReferences references={article.references} />
          </Container>
        </div>
      </article>

      <div className="article-page__return">
        <Container>
          <Link className="site-text-link" to={publicRoutePaths.articles}>
            <ArrowLeft className="site-arrow site-arrow--back" size={18} aria-hidden="true" /> All articles
          </Link>
        </Container>
      </div>
    </main>
  );
}

export default function ArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const article = getArticleBySlug(slug);

  return article ? <PublishedArticlePage article={article} /> : <NotFound />;
}

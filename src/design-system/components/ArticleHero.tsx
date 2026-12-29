import { Link } from "react-router-dom";
import Container from "./Container";
import { publicRoutePaths } from "../../app/routes";
import { formatArticleDate, type ArticleMetadata } from "../../content/articles/manifest";

type ArticleHeroProps = Readonly<{
  article: ArticleMetadata;
}>;

/**
 * @item Article hero
 * @api <ArticleHero />
 * @owns .article-hero
 *
 * The hero for every published article. From an article's metadata it renders the Articles breadcrumb, title,
 * abstract, author linked to Working with Joel, and dates on the hero surface, and recomposes at narrow widths.
 *
 * Use it once at the top of each article. The page supplies the body, source note, return navigation and tags.
 * Keep changes that should apply to all article openings here.
 */
export default function ArticleHero({ article }: ArticleHeroProps) {
  return (
    <header
      className="site-hero site-hero-surface article-hero"
      aria-labelledby="article-hero-title"
    >
      <Container>
        <nav
          className="site-hero__eyebrow article-hero__breadcrumb"
          aria-label="Breadcrumb"
        >
          <ol>
            <li>
              <Link className="site-text-link" to={publicRoutePaths.articles}>Articles</Link>
            </li>
            <li>
              <span className="article-hero__breadcrumb-separator" aria-hidden="true">
                /
              </span>
              <span aria-current="page">{article.title}</span>
            </li>
          </ol>
        </nav>

        <div className="article-hero__layout">
          <div className="article-hero__heading">
            <h1 className="site-hero__statement" id="article-hero-title">
              {article.title}
            </h1>
          </div>

          <section
            className="article-hero__abstract"
            aria-labelledby="article-abstract-title"
          >
            <h2 className="site-label site-label--small" id="article-abstract-title">Abstract</h2>
            <p className="site-reading">{article.abstract}</p>
          </section>

          <dl className="article-hero__details" aria-label="Article details">
            <div>
              <dt className="site-label site-label--small">Author</dt>
              <dd>
                <Link className="site-text-link" to={publicRoutePaths.workingWithJoel}>{article.author}</Link>
              </dd>
            </div>
            <div>
              <dt className="site-label site-label--small">Published</dt>
              <dd>
                <time dateTime={article.publishedAt}>
                  {formatArticleDate(article.publishedAt)}
                </time>
              </dd>
            </div>
            {article.updatedAt ? (
              <div>
                <dt className="site-label site-label--small">Updated</dt>
                <dd>
                  <time dateTime={article.updatedAt}>
                    {formatArticleDate(article.updatedAt)}
                  </time>
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </Container>
    </header>
  );
}

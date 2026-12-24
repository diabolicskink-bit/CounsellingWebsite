import ContactInvitation from "../../components/ContactInvitation";
import Container from "../../components/Container";
import { articleMetadata } from "../../content/articles/manifest";
import ArticleHero from "../../pages/articles/ArticleHero";
import CataloguePage, { type Specimens } from "./CataloguePage";
import DesignSystemSpecimen from "./DesignSystemSpecimen";

const specimens: Specimens = {
  "<Container />": record => (
    <DesignSystemSpecimen record={record} caption="The green bands are the gutters either side of the content area.">
      <div className="system-container-example">
        <Container className="system-container-example__content">Content area</Container>
      </div>
    </DesignSystemSpecimen>
  ),
  "<ArticleHero />": record => (
    <DesignSystemSpecimen record={record} caption="Shown with the first published article.">
      <ArticleHero article={articleMetadata[0]} />
    </DesignSystemSpecimen>
  ),
  "<ContactInvitation />": record => (
    <DesignSystemSpecimen record={record}>
      <ContactInvitation />
    </DesignSystemSpecimen>
  ),
};

export default function DesignSystemComponents() {
  return (
    <CataloguePage
      name="components"
      title="Components"
      description="Reusable React components and the contracts they keep, read from the components catalogue."
      specimens={specimens}
    />
  );
}

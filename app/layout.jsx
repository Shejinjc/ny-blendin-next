import './ui.css';
import './styles.css';
import './storefront.css';

export const metadata = {
  title: 'NY BlendIn | Indian Ethnic Wear',
  description: 'Explore readymade Indian suits, sarees, kurtis, tunics, kidswear and accessories.',
  referrer: 'no-referrer',
  robots: { index: false, follow: false }
};

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}




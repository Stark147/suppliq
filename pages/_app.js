import '../styles/globals.css';
import Head from 'next/head';
export default function App({Component,pageProps}){
  return(<>
    <Head>
      <title>SupplIQ — Supplement Intelligence</title>
      <meta name="description" content="Research any supplement instantly. Real PubMed studies + AI-powered scientific analysis."/>
      <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
      <meta name="theme-color" content="#04050a"/>
      <link rel="preconnect" href="https://fonts.googleapis.com"/>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&family=Figtree:wght@300;400;500;600;700&display=swap" rel="stylesheet"/>
    </Head>
    <Component {...pageProps}/>
  </>);
}

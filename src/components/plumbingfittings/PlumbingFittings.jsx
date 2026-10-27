import React from 'react';
import CategoryProductPage from '../common/CategoryProductPage';
import './PlumbingFittings.css';

const PlumbingFittings = ({ 
  onProductClick,
  title = "Plumbing Fittings",
  highlightWord = "Fittings",
  description = "Comprehensive commercial and residential plumbing solutions, UPVC/CPVC/PPR piping systems, heavy-duty valves, couplings, connectors, and precision fluid-handling accessories."
}) => {
  return (
    <CategoryProductPage
      categoryName="Plumbing Fittings"
      heroTitle={title}
      heroHighlight={highlightWord}
      heroDesc={description}
      heroBannerClass="pf-hero-banner"
      onProductClick={onProductClick}
    />
  );
};

export default PlumbingFittings;


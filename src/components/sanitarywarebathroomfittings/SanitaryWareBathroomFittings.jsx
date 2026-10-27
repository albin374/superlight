import React from 'react';
import CategoryProductPage from '../common/CategoryProductPage';
import './SanitaryWareBathroomFittings.css';

const SanitaryWareBathroomFittings = ({ 
  onProductClick,
  title = "Sanitary Ware & Bathroom Fittings",
  highlightWord = "Fittings",
  description = "Premium sanitary fixtures, elegant wash basins, modern water closets, designer faucets, shower systems, and luxury bathroom accessories engineered for style, hygiene, and lasting durability."
}) => {
  return (
    <CategoryProductPage
      categoryName="Sanitary Ware & Bathroom Fittings"
      heroTitle={title}
      heroHighlight={highlightWord}
      heroDesc={description}
      heroBannerClass="swbf-hero-banner"
      onProductClick={onProductClick}
    />
  );
};

export default SanitaryWareBathroomFittings;


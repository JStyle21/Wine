import review from './catalogReview.json';

export const getImageIssue = (product) => {
  const issue = review.imageIssues[product._id];
  const picture = product.picture || '';
  const signature = product.pictureSignature || `${picture.length}:${picture.slice(-64)}`;
  return issue?.signature === signature ? issue.message : '';
};

export const getMissingFields = (product) => {
  const missing = [];
  if (product.bought && !product.dateOfPurchase) missing.push('תאריך רכישה');
  if (!product.picture && !product.hasPicture) missing.push('תמונה');
  if (!product.description?.trim()) missing.push('תיאור');
  if (!review.notApplicableIds.includes(product._id)) {
    if (!product.country) missing.push('ארץ');
    if (!(product.alcoholPercent > 0)) missing.push('אחוז אלכוהול');
    if (product.type === 'Wine') {
      if (!product.grapeType?.length) missing.push('זני ענבים');
      if (!product.wineType) missing.push('סוג יין');
    }
  }
  if ((product.picture || product.hasPicture) && getImageIssue(product)) missing.push('התאמת תמונה');
  return missing;
};

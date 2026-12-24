// Product photos on Cloudinary, resized/cropped by Cloudinary for banners.
const CL = 'https://res.cloudinary.com/c5wcj35q/image/upload';
export const productPhoto = (slug: string, t = 'w_1100,h_1000,c_fill,g_auto') => `${CL}/${t},f_auto,q_auto/jive/products/${slug}/1.jpg`;
export const cloudinarySized = (url: string, t = 'w_1100,h_1000,c_fill,g_auto') => url.includes('/image/upload/') ? url.replace('/image/upload/', `/image/upload/${t},f_auto,q_auto/`) : url;

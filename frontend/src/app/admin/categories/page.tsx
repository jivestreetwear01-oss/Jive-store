'use client';

import ResourceManager, { ActivePill, Thumb, type FieldDef } from '@/components/admin/ResourceManager';
import { PageHeader } from '@/components/admin/ui';

const base: FieldDef[] = [
  { name: 'name', label: 'Name', required: true, half: true },
  { name: 'slug', label: 'URL slug', help: 'Leave empty to generate from the name.', half: true, placeholder: 'auto' },
  { name: 'description', label: 'Description', type: 'textarea', help: 'Shown at the top of the collection page and used for SEO.' },
  { name: 'image', label: 'Cover image', type: 'image', help: 'Portrait 3:4 works best. Used on homepage tiles and the mega menu.' },
  { name: 'sortOrder', label: 'Sort order', type: 'number', default: 0, help: 'Lower numbers appear first.', half: true },
  { name: 'isActive', label: 'Visible in store', type: 'toggle', default: true, half: true },
];

const columns = [
  { label: 'Image', render: (c: any) => <Thumb src={c.image} /> },
  { label: 'Name', render: (c: any) => (<><span className="block font-medium">{c.name}</span><span className="text-[12px] text-neutral-500">/collections/{c.slug}</span></>) },
  { label: 'Order', render: (c: any) => c.sortOrder },
  { label: 'Status', render: (c: any) => <ActivePill on={c.isActive} /> },
];

export default function AdminCategoriesPage() {
  return (
    <>
      <PageHeader title="Categories & collections" subtitle="Categories describe what a product is. Collections group products into ranges such as Premium or Anime." />
      <div className="space-y-6">
        <ResourceManager title="Categories" singular="Category" path="/categories" fields={base} columns={columns} intro="Every product belongs to exactly one category. A category cannot be deleted while products still use it." />
        <ResourceManager
          title="Collections"
          singular="Collection"
          path="/collections"
          fields={[...base, { name: 'isFeatured', label: 'Show in homepage collection tabs', type: 'toggle', default: false }]}
          columns={[...columns, { label: 'Homepage', render: (c: any) => (c.isFeatured ? 'Featured' : '—') }]}
          intro="A product can be in several collections. New collections automatically appear in the menu."
        />
      </div>
    </>
  );
}

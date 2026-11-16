import { getTranslations } from 'next-intl/server';
import { ChoiceGroup, Field } from '@/components/form/Field';
import type { ResourceResponse, ServiceResponse } from '@/lib/api';
import { FieldHints, ServiceHints } from './ServiceHints';

interface ServiceFieldsProps {
  slug: string;
  currency: string;
  resources: ResourceResponse[];
  service?: ServiceResponse;
}

/** The fields shared by the create and edit forms of a service. */
export async function ServiceFields({
  slug,
  currency,
  resources,
  service,
}: ServiceFieldsProps) {
  const t = await getTranslations('services');
  return (
    <ServiceHints
      slug={slug}
      serviceId={service?.id}
      dismissLabel={t('dismissHint')}
    >
      <Field
        name="name"
        label={t('name')}
        defaultValue={service?.name}
        required
      />
      <Field
        name="durationMinutes"
        type="number"
        label={t('duration')}
        defaultValue={service?.durationMinutes ?? 30}
        min={5}
        max={1440}
        required
      />
      <FieldHints field="durationMinutes" />
      <Field
        name="price"
        type="number"
        label={t('price')}
        hint={t('priceHint', { currency: service?.currency ?? currency })}
        defaultValue={service ? (service.priceCents / 100).toFixed(2) : '0.00'}
        min={0}
        step="0.01"
        required
      />
      <FieldHints field="price" />
      {resources.length === 0 ? (
        <p>{t('noResources')}</p>
      ) : (
        <ChoiceGroup
          type="checkbox"
          name="resourceIds"
          legend={t('resources')}
          defaultValues={service?.resourceIds}
          options={resources.map((resource) => ({
            value: resource.id,
            label: resource.name,
          }))}
        />
      )}
    </ServiceHints>
  );
}

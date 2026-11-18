import { getTranslations } from 'next-intl/server';
import { ChoiceGroup, Field, SelectField } from '@/components/form/Field';
import type {
  ResourceResponse,
  ServiceCategoryResponse,
  ServiceResponse,
} from '@/lib/api';
import { Alert } from '@/components/ui/Alert';
import { ModeFields } from './ModeFields';
import { FieldHints, ServiceHints } from './ServiceHints';

interface ServiceFieldsProps {
  slug: string;
  currency: string;
  resources: ResourceResponse[];
  categories: ServiceCategoryResponse[];
  service?: ServiceResponse;
}

/** Production time in the unit it reads best in: whole days, or hours. */
function productionDefaults(minutes: number) {
  return minutes > 0 && minutes % 1440 === 0
    ? { value: String(minutes / 1440), unit: 'days' }
    : { value: minutes > 0 ? String(minutes / 60) : '', unit: 'hours' };
}

/** The fields shared by the create and edit forms of a service. */
export async function ServiceFields({
  slug,
  currency,
  resources,
  categories,
  service,
}: ServiceFieldsProps) {
  const t = await getTranslations('services');
  const production = productionDefaults(service?.productionTimeMinutes ?? 0);
  return (
    <ServiceHints
      slug={slug}
      serviceId={service?.id}
      dismissLabel={t('dismissHint')}
    >
      <ModeFields>
        <Field
          name="name"
          label={t('name')}
          defaultValue={service?.name}
          required
        />
        <SelectField
          name="categoryId"
          label={t('category')}
          defaultValue={service?.category?.id ?? ''}
          options={[
            { value: '', label: t('noCategory') },
            ...categories.map((category) => ({
              value: category.id,
              label: category.name,
            })),
          ]}
        />
        <ChoiceGroup
          type="radio"
          name="schedulingMode"
          legend={t('mode')}
          appearance="cards"
          required
          defaultValues={[service?.schedulingMode ?? 'slot']}
          options={[
            { value: 'slot', label: t('modes.slot') },
            { value: 'order', label: t('modes.order') },
          ]}
        />
        <ChoiceGroup
          type="radio"
          name="pricingType"
          legend={t('pricing')}
          appearance="cards"
          required
          defaultValues={[service?.pricingType ?? 'fixed']}
          options={[
            { value: 'fixed', label: t('pricingTypes.fixed') },
            { value: 'quote', label: t('pricingTypes.quote') },
          ]}
        />
        <Field
          name="price"
          type="number"
          label={t('price')}
          hint={t('priceHint', { currency: service?.currency ?? currency })}
          defaultValue={
            service?.priceCents === null || service?.priceCents === undefined
              ? service
                ? ''
                : '0.00'
              : (service.priceCents / 100).toFixed(2)
          }
          min={0}
          step="0.01"
        />
        <FieldHints field="price" />
        <div
          className="flex flex-col gap-5"
          data-show-when="schedulingMode:slot"
        >
          <Field
            name="durationMinutes"
            type="number"
            label={t('duration')}
            defaultValue={service?.durationMinutes ?? 30}
            min={5}
            max={1440}
          />
          <FieldHints field="durationMinutes" />
        </div>
        <fieldset
          className="grid grid-cols-2 gap-4 max-sm:grid-cols-1 [&>legend]:mb-2 [&>legend]:text-label [&>legend]:font-medium"
          data-show-when="schedulingMode:order"
        >
          <legend>{t('productionTime')}</legend>
          <Field
            name="productionTime"
            type="number"
            label={t('productionAmount')}
            hint={t('productionHint')}
            defaultValue={production.value}
            min={0}
            step="0.5"
          />
          <SelectField
            name="productionUnit"
            label={t('productionUnit')}
            defaultValue={production.unit}
            options={[
              { value: 'hours', label: t('units.hours') },
              { value: 'days', label: t('units.days') },
            ]}
          />
        </fieldset>
        {resources.length === 0 ? (
          <Alert tone="warning">{t('noResources')}</Alert>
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
        <p className="text-label text-ink-muted">{t('resourcesHint')}</p>
      </ModeFields>
    </ServiceHints>
  );
}

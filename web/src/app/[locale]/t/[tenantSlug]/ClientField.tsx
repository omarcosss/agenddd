'use client';

import {
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import {
  Button as AriaButton,
  ComboBox,
  Dialog,
  Heading,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Modal,
  ModalOverlay,
  Popover,
  Text,
  TextField,
} from 'react-aria-components';
import { useFormContext } from '@/components/form/ActionForm';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { fieldFrameStyles, inputStyles } from '@/components/ui/styles';
import type { MemberResponse } from '@/lib/api/types';
import { createClientAction, type CreateClientResult } from './actions';

/** The entry of the list that registers a new customer instead of choosing one. */
const NEW_CLIENT = 'new';

type Client = Pick<MemberResponse, 'userId' | 'name' | 'email' | 'phone'>;

/** What identifies a customer besides the name. */
const contactOf = (client: Client) => client.phone ?? client.email ?? '';

/** The text of a chosen customer, which is also what typing searches. */
const labelOf = (client: Client) =>
  [client.name, contactOf(client)].filter(Boolean).join(' · ');

/** Lower case and without accents, so that "joao" finds "João". */
const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const digitsOf = (value: string) => value.replace(/\D/g, '');

/** By name, e-mail or phone; a number matches however it is punctuated. */
function matches(client: Client, typed: string): boolean {
  const wanted = fold(typed.trim());
  if (fold(`${labelOf(client)} ${client.email ?? ''}`).includes(wanted)) {
    return true;
  }
  const digits = /^[\d\s()+.-]+$/.test(wanted) ? digitsOf(wanted) : '';
  return digits !== '' && digitsOf(client.phone ?? '').includes(digits);
}

/**
 * Whom the staff are booking for: a searchable list of the tenant's people,
 * with a way to register a new customer without leaving the booking. Left
 * empty, the booking is for the person making it. Submits `clientId`.
 */
export function ClientField({
  slug,
  members,
}: {
  slug: string;
  members: Client[];
}) {
  const t = useTranslations('bookings');
  const { state } = useFormContext();
  const [added, setAdded] = useState<Client[]>([]);
  const [selected, setSelected] = useState<string | null>(
    state.values?.clientId || null,
  );
  const clients = [
    ...members,
    ...added.filter((one) => !members.some((m) => m.userId === one.userId)),
  ];
  const textOf = (id: string | null) => {
    const client = clients.find((one) => one.userId === id);
    return client ? labelOf(client) : '';
  };
  const [typed, setTyped] = useState(() => textOf(selected));
  /** What the dialog starts with, or `null` while it is closed. */
  const [creating, setCreating] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The text of the chosen customer is not a search: opening shows everyone.
  const query = typed === textOf(selected) ? '' : typed.trim();
  const found = clients.filter((client) => matches(client, query));
  // A phone number is not a name to register someone with.
  const newName = /\p{L}/u.test(query) ? query : '';

  function choose(id: string | null, text = textOf(id)) {
    setSelected(id);
    setTyped(text);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" data-field="clientId">
      <input type="hidden" name="clientId" value={selected ?? ''} />
      <ComboBox
        selectedKey={selected}
        onSelectionChange={(key) => {
          if (key === NEW_CLIENT) return;
          setNotice(null);
          choose(key === null ? null : String(key));
        }}
        inputValue={typed}
        onInputChange={(value) => {
          setTyped(value);
          if (value === '') setSelected(null);
        }}
        // Leaving with a half-typed search goes back to the choice made.
        onBlur={() => setTyped(textOf(selected))}
        allowsCustomValue
        menuTrigger="focus"
        className="flex min-w-0 flex-col gap-2"
      >
        <Label className="text-label font-medium text-ink">{t('client')}</Label>
        <div className={cx(fieldFrameStyles, 'relative')}>
          <Input
            placeholder={t('clientSearch')}
            autoComplete="off"
            className={cx(inputStyles, 'pr-11')}
          />
          <AriaButton className="absolute right-2 grid size-8 cursor-pointer place-items-center rounded-sm outline-none">
            <ChevronDownIcon className="size-5 text-ink-muted" aria-hidden />
          </AriaButton>
        </div>
        <Text slot="description" className="text-label text-ink-muted">
          {selected ? t('clientChosenHint') : t('clientHint')}
        </Text>
        <Popover
          offset={6}
          className="flex w-(--trigger-width) flex-col rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none entering:animate-[ag-fade_120ms_ease-out]"
        >
          <ListBox className="max-h-72 min-h-0 overflow-auto outline-none">
            {found.map((client) => (
              <ListBoxItem
                key={client.userId}
                id={client.userId}
                textValue={labelOf(client)}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-ink outline-none hover:bg-card focused:bg-card"
              >
                {({ isSelected }) => (
                  <>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-body">
                        {client.name || contactOf(client)}
                      </span>
                      <span className="truncate text-label text-ink-muted">
                        {[client.phone, client.email]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    {isSelected ? (
                      <CheckIcon
                        className="size-4 shrink-0 text-brand-ink"
                        aria-hidden
                      />
                    ) : null}
                  </>
                )}
              </ListBoxItem>
            ))}
            <ListBoxItem
              id={NEW_CLIENT}
              textValue={typed}
              onAction={() => setCreating(newName)}
              // Stays in sight however long the list is.
              className="sticky bottom-0 flex cursor-pointer items-center gap-2 border-t border-line bg-page px-3 py-2.5 text-body font-medium text-brand-ink outline-none hover:bg-card focused:bg-card"
            >
              <PlusIcon className="size-5 shrink-0" aria-hidden />
              <span className="truncate">
                {newName
                  ? t('newClientNamed', { name: newName })
                  : t('newClient')}
              </span>
            </ListBoxItem>
          </ListBox>
        </Popover>
      </ComboBox>
      {notice ? (
        <Alert tone="info" role="status">
          {notice}
        </Alert>
      ) : null}
      <ModalOverlay
        isOpen={creating !== null}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
        isDismissable
        className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay p-4 entering:animate-[ag-fade_150ms_ease-out]"
      >
        <Modal className="my-auto w-full max-w-130 rounded-xl bg-page p-8 shadow-lg outline-none max-sm:p-6">
          <Dialog className="flex flex-col gap-6 outline-none">
            <Heading slot="title" className="font-serif text-display-sm">
              {t('newClient')}
            </Heading>
            <NewClient
              slug={slug}
              initialName={creating ?? ''}
              onCancel={() => setCreating(null)}
              onCreated={(client, name) => {
                setAdded((current) => [...current, client]);
                choose(client.userId, labelOf(client));
                // The number may belong to someone registered under another name.
                setNotice(
                  fold(client.name) === fold(name)
                    ? null
                    : t('clientExists', { name: client.name }),
                );
                setCreating(null);
              }}
            />
          </Dialog>
        </Modal>
      </ModalOverlay>
    </div>
  );
}

/**
 * Name and phone of a new customer. Not a `<form>`: this dialog belongs to
 * the booking form, whose submission must not be set off from here.
 */
function NewClient({
  slug,
  initialName,
  onCreated,
  onCancel,
}: {
  slug: string;
  initialName: string;
  onCreated: (client: Client, typedName: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('bookings');
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState('');
  const [failure, setFailure] = useState<Extract<
    CreateClientResult,
    { status: 'error' }
  > | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    if (pending) return;
    startTransition(async () => {
      const result = await createClientAction(slug, { name, phone });
      if (result.status === 'error') {
        setFailure(result);
      } else {
        onCreated(result.client, name.trim());
      }
    });
  }

  const fields = [
    {
      key: 'name' as const,
      label: t('clientName'),
      value: name,
      onChange: setName,
      type: 'text',
      autoFocus: !initialName,
    },
    {
      key: 'phone' as const,
      label: t('clientPhone'),
      hint: t('clientPhoneHint'),
      value: phone,
      onChange: setPhone,
      type: 'tel',
      autoFocus: Boolean(initialName),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {failure?.message ? (
        <Alert tone="danger" role="alert">
          {failure.message}
        </Alert>
      ) : null}
      {fields.map((field) => {
        // The API names the property ("phone ..."); say it in the form's words.
        const error =
          failure?.fieldErrors[field.key] &&
          t(field.key === 'name' ? 'clientNameInvalid' : 'clientPhoneInvalid');
        return (
          <TextField
            key={field.key}
            type={field.type}
            value={field.value}
            onChange={field.onChange}
            // Opening the dialog is asking to type in it.
            // oxlint-disable-next-line jsx-a11y/no-autofocus
            autoFocus={field.autoFocus}
            isInvalid={Boolean(error)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                save();
              }
            }}
            className="flex flex-col gap-2"
          >
            <Label className="text-label font-medium text-ink">
              {field.label}
            </Label>
            <div className={cx(fieldFrameStyles, error && 'ring-danger')}>
              <Input autoComplete="off" className={inputStyles} />
            </div>
            {error ? (
              <Text slot="errorMessage" className="text-label text-danger">
                {error}
              </Text>
            ) : field.hint ? (
              <Text slot="description" className="text-label text-ink-muted">
                {field.hint}
              </Text>
            ) : null}
          </TextField>
        );
      })}
      <div className="flex flex-wrap gap-3">
        <Button onPress={save} isPending={pending}>
          {t('createClient')}
        </Button>
        <Button variant="ghost" onPress={onCancel}>
          {t('discardClient')}
        </Button>
      </div>
    </div>
  );
}

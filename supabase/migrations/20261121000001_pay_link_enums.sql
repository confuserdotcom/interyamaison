-- new values are used by the next migration, so they are committed first
alter type public.order_event_kind add value 'pay_link';
alter type public.order_event_kind add value 'pay_link_cancel';

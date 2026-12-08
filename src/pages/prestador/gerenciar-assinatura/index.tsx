import React, { useEffect, useRef, useState } from 'react';
import Footer from '../../../components/prestador/footer';
import { Alert, Divider, Form, Input, Button, notification } from 'antd';
import Header from '../../../components/prestador/index/header';
import { useMediaQuery } from 'react-responsive';
import HeaderMobile from '../../../components/prestador/index/headerMobile';
import InputMask from 'react-input-mask';
import { useServicePolicy } from '../../../hooks/useServicePolicy';
import { cancelExistingSubscription, ExistingSubscription, hasExistingSubscription, loadExistingSubscription, updateSubscriptionCard } from '../../../services/servicePolicy';

export default function Inicio() {
  const isMobile = useMediaQuery({ query: '(max-width: 768px)' });
  const account = useServicePolicy();
  const token = localStorage.getItem('authToken');
  const hasSubscription = hasExistingSubscription(account.data);
  const [billingForm] = Form.useForm();
  const componentSize = 'large' as const;
  const [showBillingForm, setShowBillingForm] = useState(false);
  const [details, setDetails] = useState<ExistingSubscription | null>(null);
  const [detailsError, setDetailsError] = useState('');
  const [detailsRevision, setDetailsRevision] = useState(0);
  const [busy, setBusy] = useState<'card' | 'cancel' | null>(null);
  const [cancelRequested, setCancelRequested] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    setDetails(null);
    setDetailsError('');
    if (!hasSubscription) return;
    const controller = new AbortController();
    let active = true;
    loadExistingSubscription(token, controller.signal).then((response) => {
      if (active) setDetails(response);
    }).catch(() => {
      if (active && !controller.signal.aborted) setDetailsError('Não foi possível consultar os detalhes da assinatura.');
    });
    return () => { active = false; controller.abort(); };
  }, [hasSubscription, account.data?.user.subscriptionId, token, detailsRevision]);

  const handleSubmit = async (values: any) => {
    if (!hasSubscription || cancelRequested || inFlight.current) return;
    inFlight.current = true;
    setBusy('card');
    try {
      await updateSubscriptionCard(token, {
        card: {
          holderName: values.card_holdername,
          number: values.card_number.replace(/\D/g, ''),
          expMonth: parseInt(values.card_expMonth, 10),
          expYear: parseInt(values.card_expYear, 10),
          cvv: values.card_cvv,
        },
        billing_address: {
          line1: values.address, zipCode: values.zipCode.replace('-', ''),
          city: values.city, state: values.state, country: values.country,
        },
      });
      billingForm.resetFields();
      setShowBillingForm(false);
      setDetailsRevision((value) => value + 1);
      notification.success({ message: 'Cartão de cobrança atualizado.' });
    } catch {
      notification.error({ message: 'Não foi possível atualizar o cartão. Tente novamente.' });
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (!hasSubscription || cancelRequested || inFlight.current) return;
    inFlight.current = true;
    setBusy('cancel');
    try {
      await cancelExistingSubscription(token);
      setCancelRequested(true);
      setShowBillingForm(false);
      billingForm.resetFields();
      account.refresh();
    } catch {
      notification.error({ message: 'Não foi possível cancelar a assinatura. Tente novamente.' });
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };


  return (
    <>
      {isMobile ? <HeaderMobile /> : <Header />}
      <div className="container">
        <h2>Gerenciar assinatura</h2>
        <Divider />

        {account.loading && <p role="status">Carregando assinatura...</p>}
        {account.error && <Alert type="error" showIcon message={account.error} action={<Button onClick={account.refresh}>Atualizar</Button>} />}
        {!account.loading && !account.error && !hasSubscription && <Alert type="info" showIcon message="Nenhuma assinatura existente vinculada à sua conta." />}
        {cancelRequested && <Alert type="success" showIcon message="Cancelamento solicitado" description="A atualização dos dados da assinatura pode levar alguns instantes." />}
        {hasSubscription && <>
          {detailsError && <Alert type="warning" showIcon message={detailsError} action={<Button onClick={() => setDetailsRevision((value) => value + 1)}>Atualizar detalhes</Button>} />}
          {details && <div style={{ marginBottom: 20 }}>
            <p>Status: {details.status === 'active' ? 'Ativa' : ['canceled', 'cancelled'].includes(details.status || '') ? 'Cancelada' : 'Consulte a situação da assinatura'}</p>
            {details.lastFourDigits && <p>Cartão com final {details.lastFourDigits}</p>}
          </div>}
          <Button disabled={busy !== null || cancelRequested} loading={busy === 'cancel'} onClick={() => void cancel()} style={{ marginBottom: 20 }}>
            Cancelar assinatura existente
          </Button>
          <br />

        <Button
          type="default"
          disabled={busy !== null || cancelRequested}
          onClick={() => setShowBillingForm(!showBillingForm)}
          style={{ marginBottom: 20 }}
        >
          {showBillingForm ? 'Cancelar' : 'Mudar cartão de cobrança'}
        </Button>

        {/* Exibe o formulário de cobrança apenas se o usuário clicar no botão */}
        {showBillingForm && (
          <Form
            form={billingForm}
            layout="vertical"
            initialValues={{ size: componentSize }}
            size={componentSize}
            onFinish={handleSubmit}  // Ação de envio no form de cobrança
          >
            <h2>Dados de cobrança</h2>

            <Form.Item label="Nome impresso no cartão" name="card_holdername" rules={[{ required: true, message: 'Informe o nome no cartão!' }]}>
              <Input />
            </Form.Item>

            <Form.Item label="Número do cartão" name="card_number" rules={[{ required: true, message: 'Informe o número do cartão!' }]}>
              <InputMask mask="9999 9999 9999 9999" maskChar={null}>
                {(inputProps) => <Input id='cardNumber' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Form.Item label="Mês de validade" name="card_expMonth" rules={[{ required: true, message: 'Informe o mês de validade!' }]}>
              <InputMask mask="99">
                {(inputProps) => <Input id='card_expMonth' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Form.Item label="Ano de validade" name="card_expYear" rules={[{ required: true, message: 'Informe o ano de validade!' }]}>
              <InputMask mask="9999">
                {(inputProps) => <Input id='card_expYear' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Form.Item label="CVV" name="card_cvv" rules={[{ required: true, message: 'Informe o CVV!' }]}>
              <InputMask mask="999">
                {(inputProps) => <Input id='card_cvv' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Divider />

            <h2>Endereço de cobrança</h2>

            <Form.Item label="Endereço" name="address" rules={[{ required: true, message: 'Informe seu endereço!' }]}>
              <Input placeholder="Ex: Rua Duque de Caxias, 560" />
            </Form.Item>

            <Form.Item label="CEP" name="zipCode" rules={[{ required: true, message: 'Informe o CEP!' }]}>
              <InputMask mask="99999-999">
                {(inputProps) => <Input id='zipCode' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Form.Item label="Cidade" name="city" rules={[{ required: true, message: 'Informe sua cidade!' }]}>
              <Input />
            </Form.Item>

            <Form.Item label="Estado" name="state" rules={[{ required: true, message: 'Informe seu estado!' }]}>
              <InputMask mask="aa">
                {(inputProps) => <Input id='state' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Form.Item label="País" name="country" rules={[{ required: true, message: 'Informe seu país!' }]}>
              <InputMask mask="aa">
                {(inputProps) => <Input id='country' {...inputProps} />}
              </InputMask>
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={busy === 'card'} disabled={busy !== null || cancelRequested}>
              Salvar mudanças
            </Button>
          </Form>
        )}
        </>}
      </div>
      <br /><br /><br />
      <Footer />
    </>
  );
}

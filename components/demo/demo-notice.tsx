"use client";

import { useState } from "react";
import { Modal, ModalHeader, ModalFooter, ModalBody, ModalTrigger } from "@/components/base/modal/modal";
import { AppButton } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";

export function DemoNotice() {
  const { reset, temporary } = useDemo();
  const [resetError, setResetError] = useState(false);
  const [message, setMessage] = useState("");
  const [isResetOpen, setIsResetOpen] = useState(false);

  return <>
    <aside className="demo-notice" aria-label="Demo collection notice"><p><strong>Demo collection.</strong> Fictional people. {temporary ? "Changes last until you reload or leave this tab." : "Changes stay in this browser."}</p>
      <ModalTrigger isOpen={isResetOpen} onOpenChange={(open) => { setIsResetOpen(open); if (open) setResetError(false); }}>
        <AppButton variant="ghost">Reset demo</AppButton>
        <Modal role="alertdialog" isDismissable={false} size="sm" className="imet-modal imet-modal-panel">
          {({ close }) => <>
            <ModalHeader title="Reset this demo?" description="This replaces your demo changes with the original 18 fictional people. It affects only the demo in this browser." showCloseButton={false} />
            {resetError && <ModalBody><p role="alert">The demo could not be reset. Browser storage may be blocked or full. Cancel to keep your current collection.</p></ModalBody>}
            <ModalFooter><AppButton variant="secondary" autoFocus onClick={() => { setIsResetOpen(false); close(); }}>Cancel</AppButton><AppButton onClick={() => { if (reset()) { setMessage("Demo reset. The original fictional people are back."); setIsResetOpen(false); close(); } else setResetError(true); }}>Reset demo</AppButton></ModalFooter>
          </>}
        </Modal>
      </ModalTrigger>
    </aside>
    <span role="status" className="sr-only">{message}</span>
  </>;
}

export function StorageError() {
  const { error, retry, useTemporary } = useDemo();
  if (!error) return null;
  return <section className="storage-error" aria-label="Demo storage error"><p role="alert">{error}</p><div className="action-row"><AppButton variant="secondary" onClick={retry}>Retry</AppButton><AppButton variant="ghost" onClick={useTemporary}>Use without saving</AppButton></div></section>;
}
